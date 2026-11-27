import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { test, stamp } from '../helpers/fixtures'
import { createFile } from '../helpers/stack'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'

const FIXTURE_DIR = path.resolve(__dirname, '..', 'fixtures')
const DOCX_FIXTURE = path.join(FIXTURE_DIR, 'office-sample.docx')

test('opens a personal Word document in OnlyOffice', async ({
  alicePage,
  aliceDrive
}) => {
  const name = `Office document ${stamp()}.docx`
  const fileId = await createFile({
    instance: USERS.alice.instance,
    name,
    content: await readFile(DOCX_FIXTURE),
    contentType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  })

  const office = new OnlyOfficePage(alicePage)
  await office.watchDocumentReady()
  await alicePage.goto(`${USERS.alice.appUrl}/#/folder`)
  await office.openFromRow(aliceDrive.row(name), fileId)
  // The editor shows its page count before the document is fetched
  await office.waitForDocumentReady()
})
