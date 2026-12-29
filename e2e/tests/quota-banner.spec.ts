import { USERS } from '../helpers/config'
import { stamp, test } from '../helpers/fixtures'
import { getDiskQuota, getDiskUsage, setDiskQuota } from '../helpers/quota'
import { createFile, createFolder } from '../helpers/stack'
import { QuotaBannerPage } from '../pages/QuotaBannerPage'

const ALICE = USERS.alice

test.describe('Storage banner above 80 percent', () => {
  // Left undefined when it could not be read, so it is not overwritten
  let previousQuota: number | null | undefined

  test.beforeAll(async () => {
    previousQuota = await getDiskQuota(ALICE.instance)
  })
  test.afterAll(async () => {
    if (previousQuota !== undefined) {
      await setDiskQuota(ALICE.instance, previousQuota)
    }
  })

  test('shows at 90 percent of the quota and closes on Dismiss', async ({
    alicePage
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Storage banner ${stamp()}`
    })
    await createFile({
      instance: ALICE.instance,
      name: `storage-${stamp()}.txt`,
      content: 'x'.repeat(10_000),
      parentId: folderId
    })
    // The quota is sized so the instance is at 90 percent of it
    const used = await getDiskUsage(ALICE.instance)
    await setDiskQuota(ALICE.instance, Math.ceil(used / 0.9))

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    const banner = new QuotaBannerPage(alicePage)
    await banner.expectShown()

    await banner.dismiss()
    await banner.expectHidden()
  })
})
