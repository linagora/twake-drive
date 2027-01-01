import { execFileSync } from 'child_process'
import { readFile } from 'fs/promises'
import path from 'path'

import { composeArgs, USERS } from '../helpers/config'
import { expect, test, stamp } from '../helpers/fixtures'
import { createFile } from '../helpers/stack'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'

const FIXTURE_DIR = path.resolve(__dirname, '..', 'fixtures')
const DOCX_FIXTURE = path.join(FIXTURE_DIR, 'office-sample.docx')

test('ships OnlyOffice fonts and themes before the server starts', () => {
  const docker = (...args: string[]): string =>
    execFileSync('docker', args, { encoding: 'utf-8' }).trim()
  const container = docker(...composeArgs('ps', '--quiet', 'onlyoffice'))
  const image = docker('inspect', '--format', '{{.Config.Image}}', container)
  const generateFonts = docker(
    'run',
    '--rm',
    '--network=none',
    '--entrypoint',
    'sh',
    image,
    '-ec',
    [
      'cd /var/www/onlyoffice/documentserver/sdkjs',
      'test -s common/AllFonts.js',
      'test -s slide/themes/themes.js',
      'printenv GENERATE_FONTS'
    ].join(' && ')
  )
  expect(generateFonts).toBe('false')
})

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
