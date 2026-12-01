import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { createFile, trashById } from '../helpers/stack'
import { ShareModalPage } from '../pages/ShareModalPage'

const ALICE = USERS.alice
const PORTRAIT = { width: 390, height: 844 }
const LANDSCAPE = { width: 844, height: 390 }
let fileId: string | null = null

test.describe('Share dialog on a phone', () => {
  // The layout of the folder changes across the phone width with this flag
  test.beforeAll(() => {
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'drive.virtualization.enabled': true
    })
  })
  test.afterAll(async () => {
    setFlags(ALICE.instance, DEFAULT_FLAGS)
    if (fileId) await trashById(ALICE.instance, fileId)
  })

  // cozy-ui mounts the content of the dialog again when it swaps its
  // transition across the mobile width: Drive keeps the dialog itself
  test('keeps the share dialog when the phone turns', async ({
    alicePage,
    aliceDrive
  }) => {
    const name = `rotate-${stamp()}.txt`
    fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: name
    })
    await alicePage.setViewportSize(PORTRAIT)
    await alicePage.goto(
      `${ALICE.appUrl}/#/folder/io.cozy.files.root-dir/file/${fileId}/share`
    )
    const modal = new ShareModalPage(alicePage)
    await modal.waitForOpen()
    // The loader of the route is a dialog too: mark the share dialog itself
    await expect(modal.contactInput).toBeVisible()
    await modal.markDialog('before-turn')
    await expect(aliceDrive.virtualList).toHaveCount(0)

    await alicePage.setViewportSize(LANDSCAPE)
    // The wide layout of the folder has rendered behind the dialog
    await expect(aliceDrive.virtualList).toBeVisible()

    await expect(modal.dialog).toBeVisible()
    await expect(modal.markedDialog('before-turn')).toHaveCount(1)
  })
})
