import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'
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
    await createFolder({ instance: ALICE.instance, name, parentId })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const view = new FileListViewPage(alicePage)
    await view.switchTo('grid')
    await view.expectView('grid')

    await alicePage.reload()
    await expect(aliceDrive.row(name).cell).toBeVisible()
    await view.expectView('grid')

    await view.switchTo('list')
    await view.expectView('list')
    await expect(aliceDrive.row(name).cell).toBeVisible()
  })
})
