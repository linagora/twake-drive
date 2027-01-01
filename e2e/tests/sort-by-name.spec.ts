import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFile, createFolder } from '../helpers/stack'
import { FileListViewPage } from '../pages/FileListViewPage'

const ALICE = USERS.alice

test.describe('Sort by name', () => {
  test('sorts a folder by name both ways, folders first', async ({
    alicePage,
    aliceDrive
  }) => {
    const parent = `Sort ${stamp()}`
    const parentId = await createFolder({
      instance: ALICE.instance,
      name: parent
    })
    const suffix = stamp()
    const folder = `k-folder-${suffix}`
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: folder,
      parentId
    })
    // Created out of alphabetical order, so the date sort cannot pass as name sort
    const files = [`m-${suffix}.txt`, `a-${suffix}.txt`, `z-${suffix}.txt`]
    const fileIds: Record<string, string> = {}
    for (const name of files) {
      fileIds[name] = await createFile({
        instance: ALICE.instance,
        name,
        content: name,
        parentId
      })
    }
    const [a, m, z] = [fileIds[files[1]], fileIds[files[0]], fileIds[files[2]]]

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(folder).cell).toBeVisible()

    const view = new FileListViewPage(alicePage)
    await view.sortByName()
    await expect.poll(() => view.listedIds()).toEqual([folderId, a, m, z])

    await view.sortByName()
    await expect.poll(() => view.listedIds()).toEqual([folderId, z, m, a])
  })
})
