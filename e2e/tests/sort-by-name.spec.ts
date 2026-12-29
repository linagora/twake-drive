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
    await createFolder({ instance: ALICE.instance, name: folder, parentId })
    const files = [`a-${suffix}.txt`, `m-${suffix}.txt`, `z-${suffix}.txt`]
    for (const name of files) {
      await createFile({
        instance: ALICE.instance,
        name,
        content: name,
        parentId
      })
    }

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(folder).cell).toBeVisible()

    const view = new FileListViewPage(alicePage)
    await view.sortByName()
    await expect.poll(() => view.listedNames()).toEqual([folder, ...files])

    await view.sortByName()
    await expect
      .poll(() => view.listedNames())
      .toEqual([folder, ...[...files].reverse()])
  })
})
