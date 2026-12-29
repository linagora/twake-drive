import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import { setFlags } from '../helpers/flags'
import { createFolder } from '../helpers/stack'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

test.describe('Office entry without the write flag', () => {
  test.beforeAll(() => {
    setFlags(USERS.alice.instance, { 'drive.office.write': false })
  })

  test.afterAll(() => {
    setFlags(USERS.alice.instance, { 'drive.office.write': true })
  })

  test('opens the paywall and creates no file', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Paywall ${stamp()}`
    })
    const folderUrl = `${USERS.alice.appUrl}/#/folder/${folderId}`
    await alicePage.goto(folderUrl)

    const createDocument = new CreateDocumentPage(alicePage)
    await createDocument.chooseOfficeText()

    await expect(alicePage).toHaveURL(
      new RegExp(`/folder/${folderId}/paywall$`)
    )
    await createDocument.expectOfficePaywall()

    // goto only changes the fragment, which keeps the folder list in memory;
    // the reload reads the folder from the stack.
    await alicePage.goto(folderUrl)
    await alicePage.reload()
    await aliceDrive.waitForEmptyState()
  })
})
