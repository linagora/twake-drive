import { destroyFileVersion } from './versions'

const makeFetchError = status =>
  Object.assign(new Error(`${status} error`), { status })

const setup = ({ fetchJSON = jest.fn().mockResolvedValue(null) } = {}) => {
  const client = {
    getStackClient: () => ({ fetchJSON }),
    collection: (doctype, options) => ({
      prefix: options?.driveId
        ? `/sharings/drives/${options.driveId}`
        : '/files'
    })
  }

  return { client, fetchJSON }
}

describe('destroyFileVersion', () => {
  it('succeeds when the version no longer exists', async () => {
    const { client } = setup({
      fetchJSON: jest.fn().mockRejectedValue(makeFetchError(404))
    })

    await expect(
      destroyFileVersion({ client, version: { id: 'file-id/2-fa3a3bec' } })
    ).resolves.toBe(null)
  })

  it('fails when the stack could not delete the version', async () => {
    const { client } = setup({
      fetchJSON: jest.fn().mockRejectedValue(makeFetchError(500))
    })

    await expect(
      destroyFileVersion({ client, version: { id: 'file-id/2-fa3a3bec' } })
    ).rejects.toThrow('500 error')
  })
})
