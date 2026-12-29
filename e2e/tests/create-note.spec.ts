import { ensureAppInstalled } from '../helpers/apps'
import { USERS } from '../helpers/config'
import { test, expect, escapeRegExp } from '../helpers/fixtures'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

const ALICE_ROOT = `${USERS.alice.appUrl}/#/folder`
const ALICE_NOTES_HOST = USERS.alice.appUrl.replace(/-drive\./, '-notes.')

test.beforeAll(() => {
  ensureAppInstalled(USERS.alice.instance, 'notes', 'registry://notes/stable')
})

test.describe('Create a note', () => {
  test('creates a note from the Add menu and lands in the Notes app', async ({
    alicePage
  }) => {
    await alicePage.goto(ALICE_ROOT)

    await new CreateDocumentPage(alicePage).chooseNote()

    await expect(alicePage).toHaveURL(
      new RegExp(`^${escapeRegExp(ALICE_NOTES_HOST)}/`),
      { timeout: 30_000 }
    )
  })
})
