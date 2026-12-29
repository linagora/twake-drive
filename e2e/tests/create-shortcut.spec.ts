import { USERS } from '../helpers/config'
import { test, expect, escapeRegExp, stamp } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

test.describe('Create a shortcut', () => {
  test('creates a shortcut from the Add menu and opens its address', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Shortcut ${stamp()}`
    })
    const targetId = await createFolder({
      instance: USERS.alice.instance,
      name: `Target ${stamp()}`
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)

    const name = `Shortcut ${stamp()}`
    const address = `${USERS.alice.appUrl}/#/folder/${targetId}`
    const createDocument = new CreateDocumentPage(alicePage)
    await createDocument.chooseShortcut()
    await createDocument.fillShortcut(name, address)
    await createDocument.expectShortcutDialogGone()

    await expect(aliceDrive.row(`${name}.url`).cell).toBeVisible()

    const opened = alicePage.waitForEvent('popup')
    await aliceDrive.row(`${name}.url`).open()
    await expect(await opened).toHaveURL(
      new RegExp(`^${escapeRegExp(address)}$`)
    )
  })
})
