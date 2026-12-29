import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import { createFile, createFolder } from '../helpers/stack'
import { QualifyFilePage } from '../pages/QualifyFilePage'

const ALICE = USERS.alice

test.describe('Qualify a file', () => {
  test('categorizes a file with a theme and an item, shown in its menu', async ({
    alicePage,
    aliceDrive
  }) => {
    const parent = `Qualify ${stamp()}`
    const parentId = await createFolder({
      instance: ALICE.instance,
      name: parent
    })
    const name = `Passport ${stamp()}.txt`
    await createFile({
      instance: ALICE.instance,
      name,
      content: name,
      parentId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const qualify = new QualifyFilePage(alicePage)
    const item = t('cozy-client:Scan.items.passport')
    await qualify.open(aliceDrive.row(name))
    await qualify.choose(t('cozy-client:Scan.themes.identity'), item)

    await qualify.expectQualifiedAs(aliceDrive.row(name), item)
  })
})
