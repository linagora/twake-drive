import type { Page } from '@playwright/test'

import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import {
  createAndShareFolderWithBob,
  createOwnedDrive as createOwnedDriveOverHttp,
  holdFileSharings,
  openSharedDrive
} from '../helpers/sharing'
import {
  createFile,
  createFolder,
  fetchFileMetadataByPath,
  findDriveSharingIdForFile,
  trashByName
} from '../helpers/stack'
import type { DrivePage } from '../pages/DrivePage'
import { MoveToPage } from '../pages/MoveToPage'
import { SidebarPage } from '../pages/SidebarPage'

const ALICE = USERS.alice
const createdNames: string[] = []

/** Alice shares a new folder as a drive, with one file in it. With
 * `parentName`, the drive and the file go side by side in a new folder of My
 * Drive. */
async function createOwnedDrive(
  alicePage: Page,
  aliceDrive: DrivePage,
  { parentName }: { parentName?: string } = {}
): Promise<{
  driveName: string
  fileName: string
  driveId: string
  drivePath: string
  parentId?: string
}> {
  const driveName = `Owner Move Drive ${stamp()}`
  const fileName = `owner-move-${stamp()}.txt`
  createdNames.push(...(parentName ? [parentName] : [driveName, fileName]))
  const parentId = parentName
    ? await createFolder({ instance: ALICE.instance, name: parentName })
    : undefined
  await createAndShareFolderWithBob(alicePage, aliceDrive, driveName, {
    parentId
  })
  const drivePath = `${parentName ? `/${parentName}` : ''}/${driveName}`
  const { data: folder } = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: drivePath
  })
  if (!folder) throw new Error(`${driveName} was not created`)
  await createFile({
    instance: ALICE.instance,
    name: fileName,
    content: fileName,
    parentId: parentId ?? folder.id
  })
  return { driveName, fileName, driveId: folder.id, drivePath, parentId }
}

test.afterAll(async () => {
  for (const name of createdNames) await trashByName(ALICE.instance, name)
})

test('the owner moves a file out of her shared drive to My Drive, and it leaves the drive of the member', async ({
  alicePage,
  aliceDrive,
  bobPage,
  bobDrive
}) => {
  const { driveName, fileName, driveId } = await createOwnedDrive(
    alicePage,
    aliceDrive
  )
  await openSharedDrive(bobPage, USERS.bob, bobDrive, driveName)
  await bobDrive.row(fileName).waitVisible()
  await bobDrive.markDocument('before-move')

  await alicePage.goto(`${ALICE.appUrl}/#/folder/${driveId}`)

  const row = aliceDrive.row(fileName)
  const moveTo = await row.openMoveTo()
  await moveTo.openDriveRoot()
  await moveTo.clickMove()
  await moveTo.confirmMovingOutsideSharedFolder(driveName)

  await expect(moveTo.dialogLocator).toBeHidden()
  await row.waitHidden()
  await bobDrive.row(fileName).waitHidden({ timeout: 30_000 })
  await expect(bobDrive.markedDocument('before-move')).toHaveCount(1)
  await alicePage.goto(`${ALICE.appUrl}/#/folder`)
  await row.waitVisible()
})

test('the owner moves a file back to the root of her shared drive, which keeps the file of the same name', async ({
  alicePage,
  aliceDrive
}) => {
  const { driveName, fileName, driveId, drivePath } = await createOwnedDrive(
    alicePage,
    aliceDrive
  )
  const subfolderId = await createFolder({
    instance: ALICE.instance,
    name: 'Subfolder',
    parentId: driveId
  })
  await createFile({
    instance: ALICE.instance,
    name: fileName,
    content: 'moved',
    parentId: subfolderId
  })
  const { data: kept } = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: `${drivePath}/${fileName}`
  })
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${subfolderId}`)

  const moveTo = await aliceDrive.row(fileName).openMoveTo()
  await moveTo.openDriveRoot()
  await moveTo.openFolder(driveName)
  await moveTo.clickMove()

  await expect(moveTo.dialogLocator).toBeHidden()
  await aliceDrive.row(fileName).waitHidden()
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${driveId}`)
  await aliceDrive.row(fileName).waitVisible()
  await expect(aliceDrive.matching(fileName.replace('.txt', ''))).toHaveCount(2)
  const { data: stillThere } = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: `${drivePath}/${fileName}`
  })
  expect(stillThere?.id).toBe(kept?.id)
})

test('the owner who opens her drive by its shared drive link moves a file from a subfolder to its root', async ({
  alicePage,
  aliceDrive
}) => {
  const driveName = `Owner Link Drive ${stamp()}`
  const fileName = `owner-link-${stamp()}.txt`
  createdNames.push(driveName)
  await createOwnedDriveOverHttp(ALICE.instance, driveName)
  const { data: driveRoot } = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: `/${driveName}`
  })
  if (!driveRoot) throw new Error(`${driveName} was not created`)
  const driveId = driveRoot.id
  const subfolderId = await createFolder({
    instance: ALICE.instance,
    name: 'Subfolder',
    parentId: driveId
  })
  const movedName = `sub-${fileName}`
  await createFile({
    instance: ALICE.instance,
    name: movedName,
    content: movedName,
    parentId: subfolderId
  })
  const sharingId = await findDriveSharingIdForFile({
    instance: ALICE.instance,
    fileId: driveId
  })
  await alicePage.goto(
    `${ALICE.appUrl}/#/shareddrive/${sharingId}/${subfolderId}`
  )

  const moveTo = await aliceDrive.row(movedName).openMoveTo()
  // It opens where the file is, in the drive
  await expect(moveTo.breadcrumb).toContainText('Subfolder')
  await moveTo.expectMoveDisabled()
  await moveTo.openAncestor(driveName)
  await moveTo.clickMove()
  await expect(moveTo.dialogLocator).toBeHidden()

  await aliceDrive.row(movedName).waitHidden()
  await aliceDrive.openBreadcrumbItem('Owner Link Drive')
  await aliceDrive.row(movedName).waitVisible()
  const moved = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: `/${driveName}/${movedName}`
  })
  expect(moved.data?.attributes.name).toBe(movedName)
})

test('the owner cuts a file out of her shared drive and pastes it in My Drive', async ({
  alicePage,
  aliceDrive
}) => {
  const { driveName, fileName, driveId } = await createOwnedDrive(
    alicePage,
    aliceDrive
  )
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${driveId}`)
  await aliceDrive.row(fileName).select()
  await aliceDrive.cutSelection()

  // The clipboard lives in the app: reach the destination without a reload
  await new SidebarPage(alicePage).goToMyDrive()
  await aliceDrive.row(driveName).waitVisible()
  await aliceDrive.startPaste()
  await new MoveToPage(alicePage).confirmMovingOutsideSharedFolder(driveName)
  await aliceDrive.expectPasted()

  await expect(aliceDrive.row(fileName).cell).toBeVisible()
  const moved = await fetchFileMetadataByPath({
    instance: ALICE.instance,
    path: `/${fileName}`
  })
  expect(moved.data?.attributes.name).toBe(fileName)
})

test('a paste made before the sharings are loaded still takes the file out of her shared drive', async ({
  alicePage,
  aliceDrive
}) => {
  const { driveName, fileName, driveId } = await createOwnedDrive(
    alicePage,
    aliceDrive
  )
  const releaseSharings = await holdFileSharings(alicePage)
  await alicePage.goto(`${ALICE.appUrl}/#/folder/${driveId}`)
  await alicePage.reload()
  await aliceDrive.row(fileName).select()
  await aliceDrive.cutSelection()
  await new SidebarPage(alicePage).goToMyDrive()
  await aliceDrive.row(driveName).waitVisible()
  await aliceDrive.startPaste()
  await releaseSharings()

  await new MoveToPage(alicePage).confirmMovingOutsideSharedFolder(driveName)
  await aliceDrive.expectPasted()
  await aliceDrive.row(fileName).waitVisible()
})

for (const isLoading of [false, true]) {
  test(`the owner drags a file of My Drive onto her shared drive${isLoading ? ' before the sharings are loaded' : ''}`, async ({
    alicePage,
    aliceDrive
  }) => {
    // The root grows with the other specs: a folder of their own keeps both
    // rows visible in the list during the drag
    const { driveName, fileName, drivePath, parentId } = await createOwnedDrive(
      alicePage,
      aliceDrive,
      { parentName: `Owner Move ${stamp()}` }
    )
    const releaseSharings = isLoading ? await holdFileSharings(alicePage) : null
    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await alicePage.reload()

    await aliceDrive.dragRowOnto(fileName, driveName)
    await releaseSharings?.()

    await aliceDrive.row(fileName).waitHidden()
    const moved = await fetchFileMetadataByPath({
      instance: ALICE.instance,
      path: `${drivePath}/${fileName}`
    })
    expect(moved.data?.attributes.name).toBe(fileName)
  })
}
