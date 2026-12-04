import type { Page, Request } from '@playwright/test'

import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import {
  createAndShareFolderWithBob,
  createEditableLink,
  openSharedDrive
} from '../helpers/sharing'
import {
  createFile,
  createFolder,
  fetchFileContent,
  trashById
} from '../helpers/stack'
import { PublicLinkPage } from '../pages/PublicLinkPage'
import { UploadConflictDialogPage } from '../pages/UploadConflictDialogPage'

const ALICE = USERS.alice

/** The lookup by path Drive makes to find the file an upload replaces. */
const waitForLookupByPath = (page: Page): Promise<Request> =>
  page.waitForRequest(request => {
    const url = new URL(request.url())
    return url.pathname.endsWith('/metadata') && url.searchParams.has('Path')
  })

const lookedUpPath = async (lookup: Promise<Request>): Promise<string | null> =>
  new URL((await lookup).url()).searchParams.get('Path')

const textFile = (
  name: string,
  content: string
): { name: string; mimeType: string; buffer: Buffer } => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(content)
})

// The shared folder is not at the root of Alice: the paths given to the
// people it is shared with start at the shared folder, and Drive sends them
// back to find the file that an upload replaces.
test.describe('Paths of a share in a folder of its owner', () => {
  let parentId: string

  test.beforeEach(async () => {
    parentId = await createFolder({
      instance: ALICE.instance,
      name: `Share parent ${stamp()}`
    })
  })
  test.afterEach(async () => {
    await trashById(ALICE.instance, parentId)
  })

  test('a drive member replaces a file', async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive
  }) => {
    const driveName = `Nested drive ${stamp()}`
    const name = `drive-${stamp()}.txt`
    await createAndShareFolderWithBob(alicePage, aliceDrive, driveName, {
      parentId,
      seed: async () => {
        await aliceDrive.uploadFiles(textFile(name, 'first'))
        await aliceDrive.row(name).waitVisible()
      }
    })
    const fileId = await aliceDrive.row(name).fileId()

    await openSharedDrive(bobPage, USERS.bob, bobDrive, driveName)
    await bobDrive.row(name).waitVisible()
    const lookup = waitForLookupByPath(bobPage)
    await bobDrive.uploadFiles(textFile(name, 'second'))
    await new UploadConflictDialogPage(bobPage).replace()

    expect(await lookedUpPath(lookup)).toBe(`/${driveName}/${name}`)
    await expect
      .poll(() => fetchFileContent({ instance: ALICE.instance, fileId }))
      .toBe('second')
  })

  test('a public link visitor replaces a file', async ({
    alicePage,
    aliceDrive,
    publicPage
  }) => {
    const folder = `Nested link ${stamp()}`
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: folder,
      parentId
    })
    const name = `link-${stamp()}.txt`
    const fileId = await createFile({
      instance: ALICE.instance,
      name,
      content: 'first',
      parentId: folderId
    })
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    await aliceDrive.row(name).waitVisible()
    const url = await createEditableLink(alicePage, aliceDrive)

    const visitor = new PublicLinkPage(publicPage)
    await visitor.open(url)
    await expect(visitor.row(name).cell).toBeVisible()
    const lookup = waitForLookupByPath(publicPage)
    await visitor.uploadFiles(textFile(name, 'second'))
    await new UploadConflictDialogPage(publicPage).replace()

    expect(await lookedUpPath(lookup)).toBe(`/${folder}/${name}`)
    await expect
      .poll(() => fetchFileContent({ instance: ALICE.instance, fileId }))
      .toBe('second')
  })
})
