import { readFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import {
  openFolderInDrive,
  openSharedDrive,
  waitForSharingRow
} from '../helpers/sharing'
import { createFile, createFolder } from '../helpers/stack'
import { FileViewerPage } from '../pages/FileViewerPage'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'

test('offers editing under a writable nested share, not for its read-only sibling in the same drive', async ({
  alicePage,
  aliceDrive,
  bobPage,
  bobDrive
}) => {
  const instance = USERS.alice.instance
  const parent = `Outer PDF ${stamp()}`
  const child = `Inner PDF ${stamp()}`
  const parentId = await createFolder({ instance, name: parent })
  const childId = await createFolder({ instance, parentId, name: child })
  const content = await readFile(
    path.resolve(__dirname, '../fixtures/sample.pdf')
  )
  const addPdf = (parentId: string, name: string) =>
    createFile({
      instance,
      parentId,
      name,
      content,
      contentType: 'application/pdf'
    })
  await addPdf(parentId, 'sibling.pdf')
  const id = await addPdf(childId, 'nested.pdf')
  for (const user of [USERS.alice, USERS.bob]) {
    setFlags(user.instance, {
      ...DEFAULT_FLAGS,
      'drive.onlyoffice.pdf-editing.enabled': true
    })
  }
  try {
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${parentId}`)
    const parentShare = await aliceDrive.openShareModal()
    await parentShare.setNewMemberRole('Viewer')
    await parentShare.addMember(USERS.bob.email)
    await parentShare.share()
    await waitForSharingRow(bobPage, USERS.bob, bobDrive, parent)
    await openSharedDrive(bobPage, USERS.bob, bobDrive, parent)
    const entry = bobPage.url()
    const driveId = new URL(entry).hash.match(/\/shareddrive\/([^/]+)/)?.[1]
    expect(driveId).toBeTruthy()
    const viewer = new FileViewerPage(bobPage)
    const siblingAccess = bobPage.waitForResponse(
      response =>
        new URL(response.url()).pathname.includes(
          `/drives/${driveId}/recipients/`
        ) && response.ok()
    )
    await bobDrive.row('sibling.pdf').open()
    await siblingAccess
    await viewer.expectPdfPage({ editable: false })
    await bobPage.goto(entry)
    await openFolderInDrive(bobPage, bobDrive, child)
    await bobDrive.row('nested.pdf').open()
    await viewer.expectPdfPage({ editable: false })
    const returnUrl = bobPage.url()
    const nestedShare = await aliceDrive.row(child).share()
    await nestedShare.selectMemberRole('bob', 'Editor')
    await nestedShare.close()
    await viewer.expectPdfPage()
    await expect(bobPage).toHaveURL(returnUrl)
    const opened = bobPage.waitForRequest(
      req =>
        new URL(req.url()).pathname ===
        `/sharings/drives/${driveId}/office/${id}/open`
    )
    const office = new OnlyOfficePage(bobPage)
    await office.watchDocumentReady()
    await viewer.editPdf()
    await opened
    await office.waitForDocumentReady('edit')
    await office.backToViewer()
    await expect(bobPage).toHaveURL(returnUrl)
    await viewer.expectPdfPage()

    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${childId}`)
    const move = await aliceDrive.row('nested.pdf').openMoveTo()
    await move.openAncestor(parent)
    await Promise.all([
      bobPage.waitForResponse(
        response =>
          new URL(response.url()).pathname.endsWith(
            `/drives/${driveId}/recipients/${id}`
          ) && response.ok()
      ),
      move.confirm()
    ])
    await viewer.expectPdfPage({ editable: false })
    await expect(bobPage).toHaveURL(returnUrl)
  } finally {
    for (const user of [USERS.alice, USERS.bob])
      setFlags(user.instance, DEFAULT_FLAGS)
  }
})

for (const role of ['Viewer', 'Editor'] as const) {
  test(`opens the shared PDF as ${role} before offering any editor`, async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    for (const user of [USERS.alice, USERS.bob]) {
      setFlags(user.instance, {
        ...DEFAULT_FLAGS,
        'drive.onlyoffice.pdf-editing.enabled': true
      })
    }
    try {
      const folder = `PdfShare-${stamp()}`
      const folderId = await createFolder({
        instance: USERS.alice.instance,
        name: folder
      })
      const name = `report-${stamp()}.pdf`
      const id = await createFile({
        instance: USERS.alice.instance,
        name,
        content: await readFile(
          path.resolve(__dirname, '../fixtures/sample.pdf')
        ),
        contentType: 'application/pdf',
        parentId: folderId
      })
      await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)
      const modal = await aliceDrive.openShareModal()
      await modal.setNewMemberRole(role)
      await modal.addMember(USERS.bob.email)
      await modal.share()
      const office = new OnlyOfficePage(bobPage)
      await office.watchDocumentReady()
      await openSharedDrive(bobPage, USERS.bob, bobDrive, folder)
      const driveId = new URL(bobPage.url()).hash.match(
        /\/shareddrive\/([^/]+)/
      )?.[1]
      expect(driveId).toBeTruthy()
      const opens: string[] = []
      bobPage.on('request', request => {
        const { pathname } = new URL(request.url())
        if (/\/(office|editor)\/[^/]+\/open$/.test(pathname))
          opens.push(pathname)
      })
      await bobDrive.row(name).open()
      const viewer = new FileViewerPage(bobPage)
      await viewer.expectPdfPage({ editable: role === 'Editor' })
      expect(opens).toEqual([])
      if (role === 'Editor') {
        const returnUrl = bobPage.url()
        await viewer.editPdf()
        await expect
          .poll(() => opens)
          .toContain(`/sharings/drives/${driveId}/office/${id}/open`)
        await expect(bobPage).toHaveURL(
          url =>
            url.origin === new URL(USERS.alice.appUrl).origin &&
            url.hash.startsWith(`#/onlyoffice/${id}`)
        )
        await office.waitForDocumentReady()
        await office.backToViewer()
        await expect(bobPage).toHaveURL(returnUrl)
        await viewer.expectPdfPage()
      }
    } finally {
      for (const user of [USERS.alice, USERS.bob])
        setFlags(user.instance, DEFAULT_FLAGS)
    }
  })
}
