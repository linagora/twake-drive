import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { escapeRegExp, expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { createFile, createFolder } from '../helpers/stack'
import { FileViewerPage } from '../pages/FileViewerPage'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'

const ALICE = USERS.alice
const PDF_FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'sample.pdf')

test.describe('PDF in OnlyOffice', () => {
  test.beforeAll(() => {
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'drive.onlyoffice.pdf-editing.enabled': true,
      'drive.onlyoffice.pdf-open-directly.enabled': false
    })
  })
  test.afterAll(() => {
    // Setting flags merges them: the flag has to be turned off by name
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'drive.onlyoffice.pdf-editing.enabled': false
    })
  })

  test('reads the PDF before opening OnlyOffice on Edit, then returns to the viewer', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Office PDF ${stamp()}`
    })
    const name = `office-${stamp()}.pdf`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: await readFile(PDF_FIXTURE),
      contentType: 'application/pdf',
      parentId: folderId
    })

    const office = new OnlyOfficePage(alicePage)
    const viewer = new FileViewerPage(alicePage)
    const editorOpens: string[] = []
    alicePage.on('request', request => {
      if (
        /\/(office|editor)\/[^/]+\/open$/.test(new URL(request.url()).pathname)
      )
        editorOpens.push(request.url())
    })
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    await aliceDrive.row(name).open()
    const viewerUrl = new RegExp(
      `/folder/${escapeRegExp(folderId)}/file/${escapeRegExp(fileId)}$`
    )
    await expect(alicePage).toHaveURL(viewerUrl)
    await viewer.expectPdfPage()
    expect(editorOpens).toEqual([])
    await viewer.editPdf()
    await expect(alicePage).toHaveURL(
      new RegExp(`/onlyoffice/${escapeRegExp(fileId)}\\?`)
    )
    await office.enterPdfEditingMode()
    expect(
      editorOpens.some(
        url => new URL(url).pathname === `/office/${fileId}/open`
      )
    ).toBe(true)
    await office.backToViewer()
    await expect(alicePage).toHaveURL(viewerUrl)
    await viewer.expectPdfPage()
  })

  test('opens the PDF in OnlyOffice from the list and returns to that list', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Direct PDF ${stamp()}`
    })
    const name = `direct-${stamp()}.pdf`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: await readFile(PDF_FIXTURE),
      contentType: 'application/pdf',
      parentId: folderId
    })
    const folderUrl = `${ALICE.appUrl}/#/folder/${folderId}`
    const office = new OnlyOfficePage(alicePage)
    setFlags(ALICE.instance, {
      'drive.onlyoffice.pdf-open-directly.enabled': true
    })
    try {
      await alicePage.goto(folderUrl)
      await aliceDrive.row(name).open()
      await expect(alicePage).toHaveURL(
        new RegExp(`/onlyoffice/${escapeRegExp(fileId)}\\?`)
      )
      await office.enterPdfEditingMode()
      await office.backToViewer()
      await expect(alicePage).toHaveURL(folderUrl)
      await aliceDrive.row(name).waitVisible()
    } finally {
      setFlags(ALICE.instance, {
        'drive.onlyoffice.pdf-open-directly.enabled': false
      })
    }
  })
})
