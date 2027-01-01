import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { startPointerTestApp } from '../helpers/pointerTestApp'
import { createFolder } from '../helpers/stack'
import { PointerTestAppPage } from '../pages/PointerTestAppPage'

test.skip(
  process.env.E2E_POINTERS !== '1',
  'Requires the pointer-enabled test runtime'
)

test('@e2e-pointer creates and reopens a Grist document in a personal folder', async ({
  alicePage,
  aliceDrive
}) => {
  const app = await startPointerTestApp('grist')
  try {
    setFlags(USERS.alice.instance, {
      'drive.docs-v2.enabled': true,
      'gristng.embedded-app-url': app.url
    })
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Grist ${stamp()}`
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)
    const document = new PointerTestAppPage(alicePage)
    await document.create('Grist')
    await expect(document.document).toBeVisible()
    const documentUrl = alicePage.url()
    await alicePage.goBack()
    await aliceDrive.row('Test document.grist').waitVisible({ timeout: 30_000 })
    await expect(aliceDrive.row('Test document.grist').cell).toBeVisible()
    await aliceDrive.row('Test document.grist').open()
    await expect(document.document).toBeVisible()
    expect(alicePage.url()).toBe(documentUrl)
  } finally {
    setFlags(USERS.alice.instance, {
      ...DEFAULT_FLAGS,
      'gristng.embedded-app-url': ''
    })
    await app.close()
  }
})
