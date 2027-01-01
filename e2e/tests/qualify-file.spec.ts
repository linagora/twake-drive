import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import {
  createFile,
  createFolder,
  fetchFileMetadataByPath
} from '../helpers/stack'
import { QualifyFilePage } from '../pages/QualifyFilePage'

const ALICE = USERS.alice

test.describe('Qualify a file', () => {
  test('sets the document type from the details panel, kept after a reload', async ({
    alicePage,
    aliceDrive
  }) => {
    const parent = `Qualify ${stamp()}`
    const parentId = await createFolder({
      instance: ALICE.instance,
      name: parent
    })
    const name = `Passport ${stamp()}.txt`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: name,
      parentId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const qualify = new QualifyFilePage(alicePage)
    const item = t('cozy-client:Scan.items.passport')
    await qualify.openDetails(aliceDrive.row(name))
    await qualify.openDocumentType()
    await qualify.choose({
      fileId,
      theme: t('cozy-client:Scan.themes.identity'),
      item
    })

    await alicePage.reload()
    await qualify.expectType(item)

    const stored = await fetchFileMetadataByPath({
      instance: ALICE.instance,
      path: `/${parent}/${name}`
    })
    expect(stored.data?.attributes.metadata?.qualification?.label).toBe(
      'passport'
    )
  })
})
