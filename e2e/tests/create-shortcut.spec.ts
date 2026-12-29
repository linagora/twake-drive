import { USERS } from '../helpers/config'
import { test, expect, escapeRegExp, stamp } from '../helpers/fixtures'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

const ALICE_ROOT = `${USERS.alice.appUrl}/#/folder`

test.describe('Create a shortcut', () => {
  test('creates a shortcut from the Add menu and opens its address', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const name = `Shortcut ${stamp()}`
    const address = `${USERS.alice.appUrl}/#/folder`
    const createDocument = new CreateDocumentPage(alicePage)
    await createDocument.chooseShortcut()
    await createDocument.fillShortcut(name, address)
    await createDocument.expectShortcutDialogGone()

    await expect(aliceDrive.row(`${name}.url`).cell).toBeVisible()

    const opened = alicePage.waitForEvent('popup')
    await aliceDrive.row(`${name}.url`).open()
    await expect(await opened).toHaveURL(
      new RegExp(`^${escapeRegExp(address)}`)
    )
  })
})
