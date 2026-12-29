import { USERS } from '../helpers/config'
import { stamp, test } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'
import { DesktopBannerPage } from '../pages/DesktopBannerPage'

const ALICE = USERS.alice

test.describe('Desktop app banner', () => {
  test('stays closed after a reload once closed', async ({ alicePage }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Desktop banner ${stamp()}`
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    const banner = new DesktopBannerPage(alicePage)
    await banner.expectShown()

    await banner.close()
    await banner.expectHidden()

    await alicePage.reload()
    await banner.expectSidebarOffer()
    await banner.expectHidden()
  })
})
