import { ensureAppInstalled } from '../helpers/apps'
import { USERS } from '../helpers/config'
import { test, expect, escapeRegExp, stamp } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

const ALICE_NOTES_HOST = USERS.alice.appUrl.replace(/-drive\./, '-notes.')

test.beforeAll(() => {
  ensureAppInstalled(USERS.alice.instance, 'notes', 'registry://notes/stable')
})

test.describe('Create a note', () => {
  test('creates a note in the folder and opens that note in the Notes app', async ({
    alicePage
  }) => {
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Note ${stamp()}`
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)

    const createDocument = new CreateDocumentPage(alicePage)
    const noteId = await createDocument.chooseNote()

    await expect(alicePage).toHaveURL(
      new RegExp(
        `^${escapeRegExp(ALICE_NOTES_HOST)}/.*${escapeRegExp(noteId)}`
      ),
      { timeout: 30_000 }
    )

    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)
    await createDocument.expectFileInFolder(noteId)
  })
})
