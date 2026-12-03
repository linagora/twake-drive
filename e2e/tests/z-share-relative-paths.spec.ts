import type { Page } from '@playwright/test'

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
import type { DrivePage } from '../pages/DrivePage'
import { FileViewerPage } from '../pages/FileViewerPage'
import { PublicLinkPage } from '../pages/PublicLinkPage'
import { UploadConflictDialogPage } from '../pages/UploadConflictDialogPage'

const ALICE = USERS.alice

const DRIVE_METADATA = /^\/sharings\/drives\/[^/]+\/metadata$/
const FILES_METADATA = /^\/files\/metadata$/

/** The lookup by path Drive makes to find the file an upload replaces, while
 * `replace` uploads it and confirms the replacement. */
const lookupOnReplace = async ({
  page,
  endpoint,
  name,
  replace
}: {
  page: Page
  endpoint: RegExp
  name: string
  replace: () => Promise<void>
}): Promise<string | null> => {
  const [lookup] = await Promise.all([
    page.waitForRequest(request => {
      const url = new URL(request.url())
      return (
        request.method() === 'GET' &&
        endpoint.test(url.pathname) &&
        !!url.searchParams.get('Path')?.endsWith(`/${name}`)
      )
    }),
    replace()
  ])
  return new URL(lookup.url()).searchParams.get('Path')
}

/** Alice opens her file and reads the content the replacement left. */
const expectAliceSees = async ({
  alicePage,
  aliceDrive,
  name
}: {
  alicePage: Page
  aliceDrive: DrivePage
  name: string
}): Promise<void> => {
  await aliceDrive.row(name).open()
  const viewer = new FileViewerPage(alicePage)
  await viewer.waitForOpen()
  await viewer.expectTextContent('second')
}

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
    let fileId = ''
    await createAndShareFolderWithBob(alicePage, aliceDrive, driveName, {
      parentId,
      seed: async () => {
        const folderId = new URL(alicePage.url()).hash.split('/').pop()
        if (!folderId) throw new Error(`No folder id for ${driveName}`)
        fileId = await createFile({
          instance: ALICE.instance,
          name,
          content: 'first',
          parentId: folderId
        })
      }
    })

    await openSharedDrive(bobPage, USERS.bob, bobDrive, driveName)
    await bobDrive.row(name).waitVisible()
    const lookedUp = await lookupOnReplace({
      page: bobPage,
      endpoint: DRIVE_METADATA,
      name,
      replace: async () => {
        await bobDrive.uploadFiles(textFile(name, 'second'))
        await new UploadConflictDialogPage(bobPage).replace()
      }
    })

    expect(lookedUp).toBe(`/${driveName}/${name}`)
    await expect
      .poll(() => fetchFileContent({ instance: ALICE.instance, fileId }))
      .toBe('second')
    await expectAliceSees({ alicePage, aliceDrive, name })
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
    const lookedUp = await lookupOnReplace({
      page: publicPage,
      endpoint: FILES_METADATA,
      name,
      replace: async () => {
        await visitor.uploadFiles(textFile(name, 'second'))
        await new UploadConflictDialogPage(publicPage).replace()
      }
    })

    expect(lookedUp).toBe(`/${folder}/${name}`)
    await expect
      .poll(() => fetchFileContent({ instance: ALICE.instance, fileId }))
      .toBe('second')
    await expectAliceSees({ alicePage, aliceDrive, name })
  })
})
