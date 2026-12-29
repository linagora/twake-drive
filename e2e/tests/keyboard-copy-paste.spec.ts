import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFile, createFolder } from '../helpers/stack'
import { FileListViewPage } from '../pages/FileListViewPage'
import { SidebarPage } from '../pages/SidebarPage'

const ALICE = USERS.alice

test.describe('Keyboard copy and paste', () => {
  test('selects all, copies and pastes into another folder with the keyboard', async ({
    alicePage,
    aliceDrive
  }) => {
    const suffix = stamp()
    const source = `Copy source ${suffix}`
    const destination = `Copy destination ${suffix}`
    const sourceId = await createFolder({
      instance: ALICE.instance,
      name: source
    })
    await createFolder({ instance: ALICE.instance, name: destination })
    const files = [`copy-a-${suffix}.txt`, `copy-b-${suffix}.txt`]
    for (const name of files) {
      await createFile({
        instance: ALICE.instance,
        name,
        content: name,
        parentId: sourceId
      })
    }

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${sourceId}`)
    await expect(aliceDrive.row(files[0]).cell).toBeVisible()

    const view = new FileListViewPage(alicePage)
    await view.selectAll()
    await view.copySelection()

    // The clipboard lives in the app: reach the destination without a reload
    await new SidebarPage(alicePage).goToMyDrive()
    await aliceDrive.openFolder(destination)
    await view.pasteCopied(files.length)
    for (const name of files) {
      await expect(aliceDrive.row(name).cell).toBeVisible()
    }

    // The copies leave the originals where they were
    await new SidebarPage(alicePage).goToMyDrive()
    await aliceDrive.openFolder(source)
    for (const name of files) {
      await expect(aliceDrive.row(name).cell).toBeVisible()
    }
  })
})
