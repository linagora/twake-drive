import { buildEuDssDeeplink, EU_DSS_SIGN, EU_DSS_VERIFY } from './euDss'

const setupClient = () => {
  const getDownloadLinkById = jest
    .fn()
    .mockResolvedValue('/files/downloads/secret/contract.pdf')
  const createSharingLink = jest.fn().mockResolvedValue({
    data: { attributes: { shortcodes: { code: 'TOKEN123' } } }
  })
  const client = {
    collection: jest.fn(doctype =>
      doctype === 'io.cozy.permissions'
        ? { createSharingLink }
        : { getDownloadLinkById }
    ),
    getStackClient: () => ({
      uri: 'http://cozy.tools',
      fullpath: path =>
        path.startsWith('http') ? path : 'http://cozy.tools' + path
    })
  }
  return { client, getDownloadLinkById, createSharingLink }
}

const file = {
  _id: 'file-123',
  name: 'contract.pdf',
  dir_id: 'dir-456'
}

const getQueryParams = deeplink =>
  new URLSearchParams(deeplink.substring(deeplink.indexOf('?') + 1))

describe('buildEuDssDeeplink', () => {
  it('requests a short-lived write permission on the parent folder', async () => {
    const { client, createSharingLink } = setupClient()

    await buildEuDssDeeplink(client, file, EU_DSS_SIGN)

    expect(createSharingLink).toHaveBeenCalledWith(
      { _id: 'dir-456', _type: 'io.cozy.files' },
      { verbs: ['POST'], ttl: '10m' }
    )
  })

  it('writes an xml report on verify', async () => {
    const { client } = setupClient()

    const deeplink = await buildEuDssDeeplink(client, file, EU_DSS_VERIFY)

    expect(deeplink.startsWith('eudss://verify?')).toBe(true)
    const callbackUrl = new URL(getQueryParams(deeplink).get('callback_url'))
    expect(callbackUrl.searchParams.get('Name')).toBe(
      'contract.pdf-verification.xml'
    )
  })
})

describe('buildEuDssDeeplink in a shared drive', () => {
  const sharedDriveFile = {
    _id: 'file-123',
    name: 'contract.pdf',
    dir_id: 'dir-456',
    driveId: 'drive-789'
  }

  it('reads the document through the shared drive collection', async () => {
    const { client } = setupClient()

    await buildEuDssDeeplink(client, sharedDriveFile, EU_DSS_SIGN)

    expect(client.collection).toHaveBeenCalledWith('io.cozy.files', {
      driveId: 'drive-789'
    })
  })

  it('writes the result back through the shared drive route', async () => {
    const { client } = setupClient()

    const deeplink = await buildEuDssDeeplink(
      client,
      sharedDriveFile,
      EU_DSS_SIGN
    )

    const callbackUrl = new URL(getQueryParams(deeplink).get('callback_url'))
    expect(callbackUrl.origin + callbackUrl.pathname).toBe(
      'http://cozy.tools/sharings/drives/drive-789/files/dir-456'
    )
  })
})
