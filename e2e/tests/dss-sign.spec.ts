import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import {
  downloadDocument,
  parseEuDssLink,
  postSignedResult
} from '../helpers/euDss'
import { createFile, createFolder } from '../helpers/stack'
import { DssSignPage } from '../pages/DssSignPage'

const ALICE = USERS.alice
const DOCUMENT_TEXT = 'Contract to sign.'
const SIGNED_CONTAINER = Buffer.from('signed ASiC-E container')

test.describe('EU DSS signature', () => {
  test.beforeAll(() => {
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'drive.sign.enabled': true,
      'drive.verify.enabled': true
    })
  })
  // The stack merges flags: DEFAULT_FLAGS alone turns these back off
  test.afterAll(() => {
    setFlags(ALICE.instance, DEFAULT_FLAGS)
  })

  test('the eudss link carries the document, and the signed result lands beside it', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `DSS sign ${stamp()}`
    })
    const name = `contract-${stamp()}.txt`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: DOCUMENT_TEXT,
      parentId: folderId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    const sign = new DssSignPage(alicePage)
    const link = parseEuDssLink(await sign.signFromMenu(aliceDrive.row(name)))
    expect(link.operation).toBe('sign')
    expect(link.state).toBe(fileId)
    // The file name is the last segment of the download path
    expect(
      decodeURIComponent(new URL(link.docUrl).pathname).split('/').pop()
    ).toBe(name)
    expect((await downloadDocument(link)).toString()).toBe(DOCUMENT_TEXT)

    const signedName = `${name}.asice`
    await postSignedResult(link, SIGNED_CONTAINER)
    await expect(aliceDrive.row(signedName).cell).toBeVisible()
    await expect(aliceDrive.row(name).cell).toBeVisible()
  })
})
