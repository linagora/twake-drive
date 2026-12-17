import { readFile } from 'fs/promises'
import path from 'path'

import type { Page } from '@playwright/test'

import { ensureAppInstalled } from '../helpers/apps'
import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import {
  captureRealtimeFrames,
  createEditableLink,
  fileEvents,
  openFolderInDrive,
  openSharedDrive,
  waitForSharingRow
} from '../helpers/sharing'
import {
  countFileVersions,
  createFile,
  createFolder,
  createNote,
  findDriveSharingIdForFile,
  moveAcrossDrive,
  patchFile,
  ROOT_DIR_ID,
  trashById
} from '../helpers/stack'
import type { DrivePage } from '../pages/DrivePage'
import { NotesPage } from '../pages/NotesPage'
import { OnlyOfficePage } from '../pages/OnlyOfficePage'
import { PublicLinkPage } from '../pages/PublicLinkPage'

// What the members of a shared drive that is not at the root of its owner
// see live, and the paths the realtime gives them: from the drive root for a
// member, the owner's for the owner.

const ALICE = USERS.alice
const LIVE = { timeout: 30_000 }
const DRIVE_SOCKET = /\/sharings\/drives\/[^/]+\/realtime/
const DOCX_FIXTURE = path.resolve(
  __dirname,
  '..',
  'fixtures',
  'office-sample.docx'
)
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** Alice shares the folder with Bob from inside it: a shared drive. */
const shareWithBob = async ({
  alicePage,
  aliceDrive,
  folderId
}: {
  alicePage: Page
  aliceDrive: DrivePage
  folderId: string
}): Promise<void> => {
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
  const modal = await aliceDrive.openShareModal()
  await modal.addMember(USERS.bob.email)
  await modal.share()
}

const pathsOf = (frames: string[]): string[] =>
  fileEvents(frames).flatMap(({ doc }) =>
    ['path', 'restore_path'].flatMap(key =>
      typeof doc[key] === 'string' ? [doc[key]] : []
    )
  )

test.describe
  .serial('Realtime of a shared drive in a folder of its owner', () => {
  const OUTER = `Realtime outer ${stamp()}`
  const OUTER_RENAMED = `Realtime outer renamed ${stamp()}`
  const DRIVE = `Realtime drive ${stamp()}`
  const DRIVE_RENAMED = `Realtime drive renamed ${stamp()}`
  const SUB = `Sub ${stamp()}`
  let outerId: string
  let rootId: string
  let subId: string

  test.beforeAll(async () => {
    outerId = await createFolder({ instance: ALICE.instance, name: OUTER })
    rootId = await createFolder({
      instance: ALICE.instance,
      name: DRIVE,
      parentId: outerId
    })
    subId = await createFolder({
      instance: ALICE.instance,
      name: SUB,
      parentId: rootId
    })
  })
  test.afterAll(async () => {
    // The root leaves the outer folder in the last test
    await trashById(ALICE.instance, rootId)
    await trashById(ALICE.instance, outerId)
  })

  test('Alice shares a folder of a folder with Bob', async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    await shareWithBob({ alicePage, aliceDrive, folderId: rootId })
    await waitForSharingRow(bobPage, USERS.bob, bobDrive, DRIVE)
  })

  test('the writes of Alice reach Bob live, with paths from the drive root', async ({
    bobPage,
    bobDrive
  }) => {
    test.setTimeout(240_000)
    const frames = captureRealtimeFrames(bobPage, DRIVE_SOCKET)
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    const instance = ALICE.instance

    const created = `created-${stamp()}.txt`
    const renamed = `renamed-${stamp()}.txt`
    const fileId = await createFile({
      instance,
      name: created,
      content: 'one',
      parentId: rootId
    })
    const dir = `Dir ${stamp()}`
    const dirId = await createFolder({ instance, name: dir, parentId: rootId })
    await bobDrive.row(created).waitVisible(LIVE)
    await bobDrive.row(dir).waitVisible(LIVE)

    await patchFile({ instance, fileId, attributes: { name: renamed } })
    await bobDrive.row(renamed).waitVisible(LIVE)
    await bobDrive.row(created).waitHidden(LIVE)

    // Moved inside the drive
    await patchFile({ instance, fileId, attributes: { dir_id: subId } })
    await bobDrive.row(renamed).waitHidden(LIVE)

    // Moved in from the folder above the drive, then out again
    const outside = `outside-${stamp()}.txt`
    const outsideId = await createFile({
      instance,
      name: outside,
      content: 'out',
      parentId: outerId
    })
    const sharingId = await findDriveSharingIdForFile({
      instance,
      fileId: rootId
    })
    await moveAcrossDrive({
      instance,
      sharingId,
      id: outsideId,
      dirId: rootId,
      into: true
    })
    await bobDrive.row(outside).waitVisible(LIVE)
    await moveAcrossDrive({
      instance,
      sharingId,
      id: outsideId,
      dirId: outerId,
      into: false
    })
    await bobDrive.row(outside).waitHidden(LIVE)

    // A folder moved out, a folder renamed, a file trashed
    await moveAcrossDrive({
      instance,
      sharingId,
      id: dirId,
      isDir: true,
      dirId: outerId,
      into: false
    })
    await bobDrive.row(dir).waitHidden(LIVE)
    const dir2 = `Dir2 ${stamp()}`
    const dir2Id = await createFolder({
      instance,
      name: dir2,
      parentId: rootId
    })
    await bobDrive.row(dir2).waitVisible(LIVE)
    const dir2Renamed = `Dir2 renamed ${stamp()}`
    await patchFile({
      instance,
      fileId: dir2Id,
      attributes: { name: dir2Renamed }
    })
    await bobDrive.row(dir2Renamed).waitVisible(LIVE)
    const trashed = `trashed-${stamp()}.txt`
    const trashedId = await createFile({
      instance,
      name: trashed,
      content: 'bin',
      parentId: rootId
    })
    await bobDrive.row(trashed).waitVisible(LIVE)
    await trashById(instance, trashedId)
    await bobDrive.row(trashed).waitHidden(LIVE)

    const events = fileEvents(frames)
    // Nothing above the drive root reaches Bob
    expect(frames.join('\n')).not.toContain(OUTER)
    for (const p of pathsOf(frames)) {
      expect(p.startsWith(`/${DRIVE}/`) || p === `/${DRIVE}`, p).toBe(true)
    }
    expect(
      events.find(e => e.id === dirId && e.event === 'CREATED')?.doc.path
    ).toBe(`/${DRIVE}/${dir}`)
    expect(
      events.find(e => e.id === dir2Id && e.doc.name === dir2Renamed)?.doc.path
    ).toBe(`/${DRIVE}/${dir2Renamed}`)
    // What leaves the drive is deleted for Bob, with nothing but its id
    for (const id of [outsideId, dirId]) {
      const gone = events.filter(e => e.id === id).pop()
      expect(gone?.event, id).toBe('DELETED')
      const fields = Object.keys(gone?.doc ?? {})
      expect(fields.filter(key => !key.startsWith('_'))).toEqual([])
    }
    // A file in the trash is still where it was trashed
    const binned = events.filter(e => e.id === trashedId).pop()
    expect(binned?.doc.restore_path).toBe(`/${DRIVE}`)
  })

  test('the writes of Bob reach Alice live, with her own paths', async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    test.setTimeout(180_000)
    const frames = captureRealtimeFrames(alicePage)
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${rootId}`)
    await aliceDrive.row(SUB).waitVisible()
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)

    const dir = `Bob dir ${stamp()}`
    const renamed = `Bob dir renamed ${stamp()}`
    await bobDrive.createFolder(dir)
    await aliceDrive.row(dir).waitVisible(LIVE)
    await bobDrive.row(dir).rename(renamed)
    await aliceDrive.row(renamed).waitVisible(LIVE)
    await aliceDrive.row(dir).waitHidden(LIVE)
    await bobDrive.row(renamed).sendToTrash()
    await aliceDrive.row(renamed).waitHidden(LIVE)

    const paths = fileEvents(frames)
      .filter(e => e.doc.name === dir || e.doc.name === renamed)
      .map(e => e.doc.path)
    expect(paths).toContain(`/${OUTER}/${DRIVE}/${dir}`)
    expect(paths).toContain(`/${OUTER}/${DRIVE}/${renamed}`)
  })

  test('Bob in a folder of the drive sees the writes of Alice there', async ({
    bobPage,
    bobDrive
  }) => {
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    await openFolderInDrive(bobPage, bobDrive, SUB)
    const name = `in-sub-${stamp()}.txt`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: 'sub',
      parentId: subId
    })
    await bobDrive.row(name).waitVisible(LIVE)
    const renamed = `in-sub-renamed-${stamp()}.txt`
    await patchFile({
      instance: ALICE.instance,
      fileId,
      attributes: { name: renamed }
    })
    await bobDrive.row(renamed).waitVisible(LIVE)
  })

  test('renaming the folder above the drive reaches no member', async ({
    bobPage,
    bobDrive
  }) => {
    const frames = captureRealtimeFrames(bobPage, DRIVE_SOCKET)
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    await patchFile({
      instance: ALICE.instance,
      fileId: outerId,
      attributes: { name: OUTER_RENAMED }
    })
    const name = `after-outer-${stamp()}.txt`
    await createFile({
      instance: ALICE.instance,
      name,
      content: 'x',
      parentId: rootId
    })
    await bobDrive.row(name).waitVisible(LIVE)
    expect(frames.join('\n')).not.toContain(OUTER_RENAMED)
    expect(frames.join('\n')).toContain(name)
  })

  test('after a rename of the drive root, Bob keeps getting the writes live', async ({
    bobPage,
    bobDrive
  }) => {
    test.setTimeout(180_000)
    const frames = captureRealtimeFrames(bobPage, DRIVE_SOCKET)
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)

    // The stack closes the socket after the event of the root
    const reconnected = bobPage.waitForEvent('websocket', {
      predicate: socket => DRIVE_SOCKET.test(socket.url()),
      timeout: 60_000
    })
    await patchFile({
      instance: ALICE.instance,
      fileId: rootId,
      attributes: { name: DRIVE_RENAMED }
    })
    await reconnected

    const name = `after-root-rename-${stamp()}.txt`
    await createFile({
      instance: ALICE.instance,
      name,
      content: 'x',
      parentId: rootId
    })
    await bobDrive.row(name).waitVisible(LIVE)
    const dir = `After root rename ${stamp()}`
    const dirId = await createFolder({
      instance: ALICE.instance,
      name: dir,
      parentId: rootId
    })
    await bobDrive.row(dir).waitVisible(LIVE)
    expect(fileEvents(frames).find(e => e.id === dirId)?.doc.path).toBe(
      `/${DRIVE_RENAMED}/${dir}`
    )
    expect(fileEvents(frames).find(e => e.id === rootId)?.doc.path).toBe(
      `/${DRIVE_RENAMED}`
    )
  })

  test('after a move of the drive root, Bob keeps getting the writes live', async ({
    bobPage,
    bobDrive
  }) => {
    test.setTimeout(180_000)
    const frames = captureRealtimeFrames(bobPage, DRIVE_SOCKET)
    // Renamed by the test before
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE_RENAMED)

    const reconnected = bobPage.waitForEvent('websocket', {
      predicate: socket => DRIVE_SOCKET.test(socket.url()),
      timeout: 60_000
    })
    await patchFile({
      instance: ALICE.instance,
      fileId: rootId,
      attributes: { dir_id: ROOT_DIR_ID }
    })
    await reconnected

    const dir = `After root move ${stamp()}`
    const dirId = await createFolder({
      instance: ALICE.instance,
      name: dir,
      parentId: rootId
    })
    await bobDrive.row(dir).waitVisible(LIVE)
    expect(fileEvents(frames).find(e => e.id === dirId)?.doc.path).toBe(
      `/${DRIVE_RENAMED}/${dir}`
    )
    expect(frames.join('\n')).not.toContain(OUTER_RENAMED)
  })
})

test.describe
  .serial('Notes and Office documents of a shared drive in a folder', () => {
  const OUTER = `Docs outer ${stamp()}`
  const DRIVE = `Docs drive ${stamp()}`
  let outerId: string
  let rootId: string

  test.beforeAll(async () => {
    ensureAppInstalled(ALICE.instance, 'notes', 'registry://notes/stable')
    outerId = await createFolder({ instance: ALICE.instance, name: OUTER })
    rootId = await createFolder({
      instance: ALICE.instance,
      name: DRIVE,
      parentId: outerId
    })
  })
  test.afterAll(async () => {
    await trashById(ALICE.instance, outerId)
  })

  test('Alice shares the folder with Bob', async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    await shareWithBob({ alicePage, aliceDrive, folderId: rootId })
    await waitForSharingRow(bobPage, USERS.bob, bobDrive, DRIVE)
  })

  test('Bob opens a note of the drive, and sees its rename live', async ({
    bobPage,
    bobDrive
  }) => {
    const note = await createNote({
      instance: ALICE.instance,
      title: `drive-note-${stamp()}`,
      parentId: rootId
    })
    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    await new NotesPage(bobPage).expectOpenedOn(ALICE, note.id, () =>
      bobDrive.row(note.name).open()
    )

    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    const renamed = `drive-note-renamed-${stamp()}.cozy-note`
    await patchFile({
      instance: ALICE.instance,
      fileId: note.id,
      attributes: { name: renamed }
    })
    await bobDrive.row(renamed).waitVisible(LIVE)
  })

  test('Bob edits an Office document of the drive, Alice sees the save live', async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    test.setTimeout(300_000)
    const name = `drive-doc-${stamp()}.docx`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: await readFile(DOCX_FIXTURE),
      contentType: DOCX_MIME,
      parentId: rootId
    })
    const frames = captureRealtimeFrames(alicePage)
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${rootId}`)
    await aliceDrive.row(name).waitVisible()

    await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE)
    const driveUrl = bobPage.url()
    const office = new OnlyOfficePage(bobPage)
    await office.openFromRow(bobDrive.row(name), fileId)
    await office.waitForTextEditor('Bob')
    await office.type(`Edited by Bob ${stamp()} `)
    // Closing the editor makes the Document Server send the save
    await bobPage.goto(driveUrl)

    await expect
      .poll(() => countFileVersions({ instance: ALICE.instance, fileId }), {
        timeout: 90_000
      })
      .toBeGreaterThan(0)
    await expect
      .poll(
        () =>
          fileEvents(frames).some(
            e => e.id === fileId && e.event === 'UPDATED'
          ),
        LIVE
      )
      .toBe(true)
  })

  test('a visitor of a link to a folder of the drive opens an Office document', async ({
    alicePage,
    aliceDrive,
    publicPage
  }) => {
    const sub = `Docs link ${stamp()}`
    const subId = await createFolder({
      instance: ALICE.instance,
      name: sub,
      parentId: rootId
    })
    const name = `link-doc-${stamp()}.docx`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: await readFile(DOCX_FIXTURE),
      contentType: DOCX_MIME,
      parentId: subId
    })
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${subId}`)
    await aliceDrive.row(name).waitVisible()
    const url = await createEditableLink(alicePage, aliceDrive)

    const office = new OnlyOfficePage(publicPage)
    await office.watchDocumentReady()
    await publicPage.goto(url)
    await office.openFromRow(new PublicLinkPage(publicPage).row(name), fileId)
    await office.waitForDocumentReady()
  })
})
