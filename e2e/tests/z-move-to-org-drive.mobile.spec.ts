import { Cleanup } from '../helpers/cleanup'
import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import {
  acceptOrgDrive,
  createOrgDrive,
  createOwnedDrive,
  ensureOrgInstance
} from '../helpers/sharing'
import {
  createFile,
  fetchFileMetadataByPath,
  trashByPath
} from '../helpers/stack'
import { MoveIntentPage } from '../pages/MoveIntentPage'

const ALICE = USERS.alice
const cleanup = new Cleanup()

test.afterAll(() => cleanup.run())

test('the MOVE intent moves into an organization drive, disables a read-only one and hides an owned one', async ({
  alicePage,
  aliceDrive
}) => {
  const driveName = `Org Drive ${stamp()}`
  const readOnlyName = `Read Org Drive ${stamp()}`
  const ownedName = `Owned Drive ${stamp()}`
  const fileName = `org-intent-${stamp()}.txt`
  const orgInstance = await ensureOrgInstance(ALICE)
  for (const [name, readOnly] of [
    [driveName, false],
    [readOnlyName, true]
  ] as const) {
    cleanup.add(() => trashByPath(orgInstance, `/${name}`))
    await createOrgDrive({ orgInstance, member: ALICE, name, readOnly })
    await acceptOrgDrive(alicePage, ALICE, aliceDrive, name)
  }
  cleanup.add(() => trashByPath(ALICE.instance, `/${ownedName}`))
  await createOwnedDrive(ALICE.instance, ownedName)
  cleanup.add(() => trashByPath(ALICE.instance, `/${fileName}`))
  const fileId = await createFile({
    instance: ALICE.instance,
    name: fileName,
    content: fileName
  })

  const picker = new MoveIntentPage(alicePage)
  await picker.open({ fileIds: [fileId] })
  await picker.waitReady()
  await picker.selectSharings()
  await expect(picker.namedRow(driveName)).toBeVisible()
  await picker.expectNamedRowDisabled(readOnlyName)
  await picker.expectNoNamedRow(ownedName)

  await picker.navigateToFolderOnMobile(driveName)
  await picker.confirmMove()
  await picker.confirmInsideSharing()
  await picker.waitResult()

  await alicePage.goto(`${ALICE.appUrl}/#/sharings/drives`)
  await aliceDrive.row(driveName).open()
  await aliceDrive.row(fileName).waitVisible()
  const moved = await fetchFileMetadataByPath({
    instance: orgInstance,
    path: `/${driveName}/${fileName}`
  })
  expect(moved.data?.attributes.name).toBe(fileName)
})
