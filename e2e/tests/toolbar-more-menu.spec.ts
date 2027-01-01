import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'

const ALICE = USERS.alice

// https://github.com/linagora/twake-drive/issues/4363
test('closes the folder toolbar menu once an entry is chosen', async ({
  alicePage,
  aliceDrive
}) => {
  const folderId = await createFolder({
    instance: ALICE.instance,
    name: `Toolbar menu ${stamp()}`
  })
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
  await aliceDrive.waitForEmptyState()

  await aliceDrive.downloadCurrentFolder()
  await expect(aliceDrive.toolbarMenu).toBeHidden()

  await aliceDrive.addCurrentFolderToFavorites()
  await expect(aliceDrive.toolbarMenu).toBeHidden()
})
