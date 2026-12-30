import type { Request } from '@playwright/test'

import { Cleanup } from '../helpers/cleanup'
import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import {
  acceptOrgDrive,
  createOrgDrive,
  ensureOrgInstance,
  openFolderInDrive
} from '../helpers/sharing'
import {
  createFile,
  createFolder,
  fetchFileMetadataByPath,
  fetchFolderNames,
  trashByPath
} from '../helpers/stack'

const ALICE = USERS.alice
const cleanup = new Cleanup()

test.afterAll(() => cleanup.run())

/** An organization drive Alice accepted, with `test/<folderName>` and three
 * documents in it, made on the organization's instance. */
async function createDriveWithFolder({
  alicePage,
  aliceDrive,
  readOnly = false
}: {
  alicePage: Parameters<typeof acceptOrgDrive>[0]
  aliceDrive: Parameters<typeof acceptOrgDrive>[2]
  readOnly?: boolean
}): Promise<{
  orgInstance: string
  driveName: string
  driveRootId: string
  folderName: string
  folderId: string
  documents: string[]
}> {
  const driveName = `Investigation ${stamp()}`
  const folderName = 'mon répertoire'
  const orgInstance = await ensureOrgInstance(ALICE)
  cleanup.add(() => trashByPath(orgInstance, `/${driveName}`))
  await createOrgDrive({
    orgInstance,
    member: ALICE,
    name: driveName,
    readOnly
  })
  const { data: driveRoot } = await fetchFileMetadataByPath({
    instance: orgInstance,
    path: `/${driveName}`
  })
  if (!driveRoot) throw new Error(`${driveName} was not created`)
  const testId = await createFolder({
    instance: orgInstance,
    name: 'test',
    parentId: driveRoot.id
  })
  const folderId = await createFolder({
    instance: orgInstance,
    name: folderName,
    parentId: testId
  })
  const documents = ['a.txt', 'b.txt', 'c.txt']
  for (const name of documents) {
    await createFile({
      instance: orgInstance,
      name,
      content: name,
      parentId: folderId
    })
  }
  await acceptOrgDrive(alicePage, ALICE, aliceDrive, driveName)
  await alicePage.goto(`${ALICE.appUrl}/#/sharings/drives`)
  await aliceDrive.row(driveName).open()
  await alicePage.waitForURL(/\/shareddrive\/[^/]+\/[^/]+/)
  await openFolderInDrive(alicePage, aliceDrive, 'test')
  return {
    orgInstance,
    driveName,
    driveRootId: driveRoot.id,
    folderName,
    folderId,
    documents
  }
}

test('moves a file of My Drive into an organization drive', async ({
  alicePage,
  aliceDrive
}) => {
  const driveName = `Org Drive ${stamp()}`
  const fileName = `org-move-${stamp()}.txt`
  const orgInstance = await ensureOrgInstance(ALICE)
  cleanup.add(() => trashByPath(orgInstance, `/${driveName}`))
  await createOrgDrive({ orgInstance, member: ALICE, name: driveName })
  await acceptOrgDrive(alicePage, ALICE, aliceDrive, driveName)
  cleanup.add(() => trashByPath(ALICE.instance, `/${fileName}`))
  await createFile({
    instance: ALICE.instance,
    name: fileName,
    content: fileName
  })
  await alicePage.goto(`${ALICE.appUrl}/#/folder`)

  const moveTo = await aliceDrive.row(fileName).openMoveTo()
  await moveTo.openSharings()
  await moveTo.openFolder(driveName)
  await moveTo.confirmSharedFolderMove()

  await aliceDrive.row(fileName).waitHidden()
  await alicePage.goto(`${ALICE.appUrl}/#/sharings/drives`)
  await aliceDrive.row(driveName).open()
  await aliceDrive.row(fileName).waitVisible()
})

test('moves a folder of a received organization drive to the root of that drive', async ({
  alicePage,
  aliceDrive
}) => {
  const {
    orgInstance,
    driveName,
    driveRootId,
    folderName,
    folderId,
    documents
  } = await createDriveWithFolder({ alicePage, aliceDrive })
  const driveMoves: Request[] = []
  const patches: Request[] = []
  alicePage.on('request', request => {
    const path = new URL(request.url()).pathname
    if (request.method() === 'POST' && path.endsWith('/sharings/drives/move'))
      driveMoves.push(request)
    if (request.method() === 'PATCH' && path.includes(folderId))
      patches.push(request)
  })

  const moveTo = await aliceDrive.row(folderName).openMoveTo()
  // It opens where the folder is, with its own folder already there
  await expect(moveTo.breadcrumb).toContainText('test')
  await moveTo.expectTabIndicatorUnderSelectedTab()
  await moveTo.expectMoveDisabled()
  await moveTo.openAncestor(driveName)
  await moveTo.clickMove()
  await expect(moveTo.dialogLocator).toBeHidden()

  await aliceDrive.row(folderName).waitHidden()
  await aliceDrive.openBreadcrumbItem('Investigation')
  await aliceDrive.row(folderName).waitVisible()

  expect(patches).toHaveLength(0)
  expect(driveMoves).toHaveLength(1)
  const { source, dest } = driveMoves[0].postDataJSON() as {
    source: { dir_id: string; sharing_id: string }
    dest: { dir_id: string; sharing_id: string }
  }
  expect(source.dir_id).toBe(folderId)
  expect(dest.dir_id).toBe(driveRootId)
  expect(source.sharing_id).toBeTruthy()
  expect(dest.sharing_id).toBe(source.sharing_id)

  const moved = await fetchFileMetadataByPath({
    instance: orgInstance,
    path: `/${driveName}/${folderName}`
  })
  expect(moved.data?.id).toBe(folderId)
  expect(await fetchFolderNames(orgInstance, folderId)).toEqual(documents)
  const left = await fetchFileMetadataByPath({
    instance: orgInstance,
    path: `/${driveName}/test/${folderName}`
  })
  expect(left.status).toBe(404)
})

test('offers no move to a member who can only read the organization drive', async ({
  alicePage,
  aliceDrive
}) => {
  const { folderName } = await createDriveWithFolder({
    alicePage,
    aliceDrive,
    readOnly: true
  })

  expect(await aliceDrive.row(folderName).menuItems()).not.toContain(
    t('SelectionBar.moveto')
  )
})
