import { Cleanup } from '../helpers/cleanup'
import { USERS } from '../helpers/config'
import { stamp, test } from '../helpers/fixtures'
import {
  acceptOrgDrive,
  createOrgDrive,
  ensureOrgInstance
} from '../helpers/sharing'
import { createFile, trashByPath } from '../helpers/stack'

const ALICE = USERS.alice
const cleanup = new Cleanup()

test.afterAll(() => cleanup.run())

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
