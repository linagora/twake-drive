import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import { setFlags } from '../helpers/flags'
import { createFolder } from '../helpers/stack'
import { t } from '../helpers/i18n'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'

test.describe('Office entry without the write flag', () => {
  test.beforeAll(() => {
    setFlags(USERS.alice.instance, { 'drive.office.write': false })
  })

  test.afterAll(() => {
    setFlags(USERS.alice.instance, { 'drive.office.write': true })
  })

  test('opens the paywall and creates no file', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Paywall ${stamp()}`
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)

    await new CreateDocumentPage(alicePage).chooseOfficeText()

    await expect(alicePage).toHaveURL(
      new RegExp(`/folder/${folderId}/paywall$`)
    )
    await expect(
      alicePage
        .getByText(t('cozy-ui-plus-paywall:onlyOfficePaywall.default.title'))
        .or(
          alicePage.getByText(
            t('cozy-ui-plus-paywall:onlyOfficePaywall.premium.title')
          )
        )
    ).toBeVisible()
    await aliceDrive.waitForEmptyState()
  })
})
