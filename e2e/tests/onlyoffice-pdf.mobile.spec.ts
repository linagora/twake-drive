import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { escapeRegExp, expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { createFile } from '../helpers/stack'
import { FileViewerPage } from '../pages/FileViewerPage'

import { OnlyOfficePage } from '../pages/OnlyOfficePage'

for (const { device, width, editor } of [
  { device: 'phone', width: 393, editor: 'pdf' },
  { device: 'tablet', width: 800, editor: 'onlyoffice' }
]) {
  test(`reads a PDF on ${device}, then edits with ${editor}`, async ({
    alicePage
  }) => {
    const alice = USERS.alice
    const name = `touch-${stamp()}.pdf`
    const id = await createFile({
      instance: alice.instance,
      name,
      content: await readFile(
        path.resolve(__dirname, '../fixtures/sample.pdf')
      ),
      contentType: 'application/pdf'
    })
    try {
      setFlags(alice.instance, {
        ...DEFAULT_FLAGS,
        'drive.pdf-editor.enabled': true,
        'drive.onlyoffice.pdf-editing.enabled': true,
        'drive.office.touchScreen.enabled': true,
        'drive.office.touchScreen.readOnly': editor === 'pdf'
      })
      await alicePage.setViewportSize({ width, height: 900 })
      const viewer = new FileViewerPage(alicePage)
      const office = new OnlyOfficePage(alicePage)
      await office.watchDocumentReady()
      const opens: string[] = []
      alicePage.on('request', request => {
        if (
          /\/(office|editor)\/[^/]+\/open$/.test(
            new URL(request.url()).pathname
          )
        )
          opens.push(request.url())
      })
      await alicePage.goto(`${alice.appUrl}/#/file/${id}`)
      await viewer.expectPdfDownload()
      await viewer.expectThumbnail(name)
      expect(opens).toEqual([])
      await viewer.editPdf()
      await expect(alicePage).toHaveURL(
        new RegExp(`/${editor}/${escapeRegExp(id)}\\?`)
      )
      if (editor === 'onlyoffice') await office.waitForDocumentReady()
      else await viewer.expectDrivePdfEditorPage()
    } finally {
      setFlags(alice.instance, {
        ...DEFAULT_FLAGS,
        'drive.pdf-editor.enabled': false,
        'drive.office.touchScreen.enabled': false,
        'drive.office.touchScreen.readOnly': false
      })
    }
  })
}
