import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { escapeRegExp, expect, stamp, test } from '../helpers/fixtures'
import { waitForSharingRow } from '../helpers/sharing'
import { createFile } from '../helpers/stack'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'

const DOCX_FIXTURE = path.resolve(
  __dirname,
  '..',
  'fixtures',
  'office-sample.docx'
)
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

test('shares an Office document from its editor', async ({
  alicePage,
  aliceDrive,
  bobPage,
  bobDrive
}) => {
  const name = `Shared from editor ${stamp()}.docx`
  const fileId = await createFile({
    instance: USERS.alice.instance,
    name,
    content: await readFile(DOCX_FIXTURE),
    contentType: DOCX_MIME
  })
  await alicePage.goto(`${USERS.alice.appUrl}/#/folder`)
  const office = new OnlyOfficePage(alicePage)
  await office.openFromRow(aliceDrive.row(name), fileId)

  const modal = await office.openShareModal()
  await modal.addMember(USERS.bob.email)
  await modal.share()

  await expect(alicePage).toHaveURL(
    new RegExp(`/onlyoffice/${escapeRegExp(fileId)}`)
  )
  await office.expectEditorOpen()
  await waitForSharingRow(bobPage, USERS.bob, bobDrive, name)

  // Bob edits on Alice's instance; Back must not hit the redirect again.
  const sharingsUrl = bobPage.url()
  await bobDrive.row(name).open()
  await expect(bobPage).toHaveURL(
    new RegExp(
      `^${escapeRegExp(USERS.alice.appUrl)}/public/.*${escapeRegExp(fileId)}`
    ),
    { timeout: 60_000 }
  )
  await new OnlyOfficePage(bobPage).expectEditorOpen(60_000)
  await bobPage.goBack()
  await expect(bobPage).toHaveURL(sharingsUrl)
  await bobDrive.row(name).waitVisible()
})
