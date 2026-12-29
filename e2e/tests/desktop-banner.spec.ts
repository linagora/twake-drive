import { USERS } from '../helpers/config'
import { stamp, test } from '../helpers/fixtures'
import { createFile, createFolder } from '../helpers/stack'
import { DesktopBannerPage } from '../pages/DesktopBannerPage'

const ALICE = USERS.alice

test.describe('Desktop app banner', () => {
  test('stays closed after a reload once closed', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Desktop banner ${stamp()}`
    })
    const name = `desktop-${stamp()}.txt`
    await createFile({
      instance: ALICE.instance,
      name,
      content: 'Desktop banner',
      parentId: folderId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    const banner = new DesktopBannerPage(alicePage)
    await banner.expectShown()

    await banner.close()
    await banner.expectHidden()

    await alicePage.reload()
    // The file row is rendered once the page is loaded, after the banner
    // would have read its stored state
    await aliceDrive.row(name).waitVisible()
    await banner.expectHidden()
  })
})
