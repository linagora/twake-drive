import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFile, createFolder } from '../helpers/stack'
import { FileListViewPage } from '../pages/FileListViewPage'

const ALICE = USERS.alice

test.describe('View mode', () => {
  test('keeps the grid view after a reload, then goes back to the list', async ({
    alicePage,
    aliceDrive
  }) => {
    const parent = `View ${stamp()}`
    const parentId = await createFolder({
      instance: ALICE.instance,
      name: parent
    })
    const name = `Viewed ${stamp()}`
    const childId = await createFolder({
      instance: ALICE.instance,
      name,
      parentId
    })
    const inside = `Inside ${stamp()}.txt`
    const insideId = await createFile({
      instance: ALICE.instance,
      name: inside,
      content: inside,
      parentId: childId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const view = new FileListViewPage(alicePage)
    try {
      await view.switchTo('grid')
      await view.expectView('grid')

      await alicePage.locator(`[data-file-id="${childId}"]`).dblclick()
      await expect(
        alicePage.locator(`[data-file-id="${insideId}"]`)
      ).toBeVisible()

      await alicePage.reload()
      await expect(
        alicePage.locator(`[data-file-id="${insideId}"]`)
      ).toBeVisible()
      await view.expectView('grid')

      await view.switchTo('list')
      await view.expectView('list')
      await expect(aliceDrive.row(inside).cell).toBeVisible()
    } finally {
      // Restores the list for the next test of this account, even on failure
      await view.switchTo('list')
    }
  })
})
