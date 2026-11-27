import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { createEditableLink } from '../helpers/sharing'
import { createFile, createFolder } from '../helpers/stack'
import { FileViewerPage } from '../pages/FileViewerPage'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'
import { PublicLinkPage } from '../pages/PublicLinkPage'

for (const target of ['file', 'folder']) {
  test(`reads, edits and returns to a PDF from an editable public ${target} link`, async ({
    alicePage,
    aliceDrive,
    publicPage
  }) => {
    const { instance, appUrl } = USERS.alice
    const folder = await createFolder({
      instance,
      name: `Public PDF ${stamp()}`
    })
    const name = `public-${stamp()}.pdf`
    const id = await createFile({
      instance,
      parentId: folder,
      name,
      contentType: 'application/pdf',
      content: await readFile(path.resolve(__dirname, '../fixtures/sample.pdf'))
    })
    try {
      setFlags(instance, {
        ...DEFAULT_FLAGS,
        'drive.onlyoffice.pdf-editing.enabled': true
      })
      await alicePage.goto(`${appUrl}/#/folder/${folder}`)
      await aliceDrive.row(name).waitVisible()
      const url = await createEditableLink(
        alicePage,
        aliceDrive,
        target === 'file' ? name : undefined
      )
      const office = new OnlyOfficePage(publicPage)
      await office.watchDocumentReady()
      const opens: string[] = []
      publicPage.on('request', request => {
        if (
          /\/(office|editor)\/[^/]+\/open$/.test(
            new URL(request.url()).pathname
          )
        )
          opens.push(request.url())
      })
      const visitor = new PublicLinkPage(publicPage)
      await visitor.open(url)
      if (target === 'folder') await visitor.row(name).open()
      const viewer = new FileViewerPage(publicPage)
      await viewer.expectPdfPage()
      const entry = new URL(publicPage.url())
      expect(opens).toEqual([])
      await viewer.editPdf()
      await expect(publicPage).toHaveURL(url =>
        url.hash.startsWith(`#/onlyoffice/${id}?`)
      )
      await office.waitForDocumentReady()
      await office.backToViewer()
      await viewer.expectPdfPage()
      await expect(publicPage).toHaveURL(
        url =>
          url.origin === entry.origin &&
          url.search === entry.search &&
          (url.hash || '#/') === (entry.hash || '#/')
      )
    } finally {
      setFlags(instance, DEFAULT_FLAGS)
    }
  })
}
