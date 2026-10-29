import { copyFile } from 'fs/promises'
import path from 'path'

import type { Page } from '@playwright/test'

import { USERS } from '../helpers/config'
import {
  escapeRegExp,
  expect,
  safeUnlink,
  stamp,
  test
} from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import { createFile, createFolder, trashById } from '../helpers/stack'
import type { DrivePage } from '../pages/DrivePage'
import type { MoveToPage } from '../pages/MoveToPage'

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'sample.txt')
const ALICE_ROOT = `${USERS.alice.appUrl}/#/folder`

interface MoveScenario {
  destination: string
  destinationId: string
  entries: string[]
  entryIds: string[]
  sourcePaths: string[]
  moveTo: MoveToPage
}

async function createMoveScenario(
  alicePage: Page,
  aliceDrive: DrivePage
): Promise<MoveScenario> {
  const destination = `Move destination ${stamp()}`
  const entries = [
    `Move partial A ${stamp()}.txt`,
    `Move partial B ${stamp()}.txt`
  ]

  await aliceDrive.createFolder(destination)

  const sourcePaths = entries.map(entry =>
    path.join(path.dirname(FIXTURE), entry)
  )
  await Promise.all(
    sourcePaths.map(sourcePath => copyFile(FIXTURE, sourcePath))
  )
  await aliceDrive.uploadFiles(sourcePaths)
  for (const entry of entries) {
    await aliceDrive.row(entry).waitVisible()
  }
  const entryIds = await Promise.all(
    entries.map(entry => aliceDrive.row(entry).fileId())
  )
  await aliceDrive.selectRows(entries)
  const moveTo = await aliceDrive.openMoveToForSelection()
  const destinationId = await moveTo.folderId(destination)
  await moveTo.openFolder(destination)

  return {
    destination,
    destinationId,
    entries,
    entryIds,
    sourcePaths,
    moveTo
  }
}

async function cleanupMoveScenario(
  entryIds: string[],
  sourcePaths: string[],
  destinationId: string
): Promise<void> {
  for (const entryId of entryIds) {
    await trashById(USERS.alice.instance, entryId)
  }
  await trashById(USERS.alice.instance, destinationId)
  await Promise.all(sourcePaths.map(sourcePath => safeUnlink(sourcePath)))
}

test.describe('MoveTo folder creation', () => {
  test('lists folders before disabled files in a destination', async ({
    alicePage,
    aliceDrive
  }) => {
    const destinationName = `0 MOVE destination ${stamp()}`
    const folderName = `Z MOVE folder ${stamp()}`
    const fileName = `A MOVE context ${stamp()}.txt`
    const sourceName = `0 MOVE source ${stamp()}.txt`
    let destinationId: string | null = null
    let sourceId: string | null = null
    try {
      destinationId = await createFolder({
        instance: USERS.alice.instance,
        name: destinationName
      })
      await createFolder({
        instance: USERS.alice.instance,
        name: folderName,
        parentId: destinationId
      })
      await createFile({
        instance: USERS.alice.instance,
        name: fileName,
        parentId: destinationId,
        content: 'Context'
      })
      sourceId = await createFile({
        instance: USERS.alice.instance,
        name: sourceName,
        content: 'Source'
      })
      await alicePage.goto(ALICE_ROOT)
      await aliceDrive.row(sourceName).waitVisible()
      const moveTo = await aliceDrive.row(sourceName).openMoveTo()
      await moveTo.openFolder(destinationName)
      await moveTo.expectFolderBeforeFile(folderName, fileName)
      await moveTo.close()
    } finally {
      if (sourceId) await trashById(USERS.alice.instance, sourceId)
      if (destinationId) await trashById(USERS.alice.instance, destinationId)
    }
  })

  test('creates a destination folder inline and moves the source into it', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderName = `0AA-${stamp()}`
    let createdFolder: string | null = null
    const sourceFile = `Move source ${stamp()}.txt`
    const sourceId = await createFile({
      instance: USERS.alice.instance,
      name: sourceFile,
      content: 'MoveTo folder creation fixture'
    })

    try {
      await alicePage.goto(ALICE_ROOT)
      await aliceDrive.row(sourceFile).waitVisible()

      const moveTo = await aliceDrive.row(sourceFile).openMoveTo()
      await expect(moveTo.createFolderButton).toBeVisible()
      await moveTo.showFolderCreation()

      await moveTo.creationInput.fill(folderName)
      await moveTo.creationInput.press('Enter')

      await expect(moveTo.creationForm).toBeHidden()
      createdFolder = folderName
      await expect(moveTo.breadcrumb).toHaveText(t('Nav.item_drive'))
      await expect(moveTo.isFolderSelected(folderName)).resolves.toBe(false)

      await moveTo.openFolderWithKeyboard(folderName)
      await moveTo.confirmWithKeyboard()

      await aliceDrive.row(sourceFile).waitHidden()
      await aliceDrive.row(folderName).open()
      await alicePage.waitForURL(/\/folder\/[^/]+$/)
      await expect(aliceDrive.row(sourceFile).cell).toBeVisible()
    } finally {
      await trashById(USERS.alice.instance, sourceId)
      if (createdFolder) {
        await alicePage.goto(ALICE_ROOT)
        await aliceDrive.row(createdFolder).sendToTrash()
      }
    }
  })

  test('keeps the source visible but prevents selecting it as destination', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const sourceFolder = `Move source folder ${stamp()}`
    let created = false
    try {
      await aliceDrive.createFolder(sourceFolder)
      created = true

      const moveTo = await aliceDrive.row(sourceFolder).openMoveTo()
      await moveTo.expectFolderDisabled(
        sourceFolder,
        new RegExp(escapeRegExp(t('Move.destinationSource')), 'i')
      )
      await moveTo.expectMoveDisabled()
      await moveTo.close()
    } finally {
      if (created) {
        await alicePage.goto(ALICE_ROOT)
        await aliceDrive.row(sourceFolder).sendToTrash()
      }
    }
  })
})

test.describe('MoveTo execution', () => {
  test('moves several entries completely', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)
    const scenario = await createMoveScenario(alicePage, aliceDrive)

    try {
      await scenario.moveTo.confirm()

      for (const entry of scenario.entries) {
        await aliceDrive.row(entry).waitHidden()
      }
      await aliceDrive.openFolder(scenario.destination)
      for (const entry of scenario.entries) {
        await expect(aliceDrive.row(entry).cell).toBeVisible()
      }
    } finally {
      await cleanupMoveScenario(
        scenario.entryIds,
        scenario.sourcePaths,
        scenario.destinationId
      )
    }
  })

  test('retries only failed entries after a partial success', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)
    const scenario = await createMoveScenario(alicePage, aliceDrive)

    try {
      await scenario.moveTo.failNextMove(scenario.entryIds[1])
      await scenario.moveTo.clickMove()
      await scenario.moveTo.expectPartialResult(1, 1)
      await scenario.moveTo.expectRemainingEntry(scenario.entries[1])
      await scenario.moveTo.expectDestinationLocked()

      await scenario.moveTo.clickMove()
      await expect(scenario.moveTo.dialogLocator).toBeHidden()
      expect(scenario.moveTo.moveRequestCount(scenario.entryIds[0])).toBe(1)
      expect(scenario.moveTo.moveRequestCount(scenario.entryIds[1])).toBe(2)

      for (const entry of scenario.entries) {
        await aliceDrive.row(entry).waitHidden()
      }
      await aliceDrive.openFolder(scenario.destination)
      for (const entry of scenario.entries) {
        await expect(aliceDrive.row(entry).cell).toBeVisible()
      }
    } finally {
      await cleanupMoveScenario(
        scenario.entryIds,
        scenario.sourcePaths,
        scenario.destinationId
      )
    }
  })

  test('keeps every entry in place and allows retry after a total failure', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)
    const scenario = await createMoveScenario(alicePage, aliceDrive)

    try {
      for (const entryId of scenario.entryIds) {
        await scenario.moveTo.failNextMove(entryId)
      }
      await scenario.moveTo.clickMove()
      await scenario.moveTo.expectTotalFailure()

      for (const entry of scenario.entries) {
        await expect(aliceDrive.row(entry).cell).toBeVisible()
      }

      await scenario.moveTo.confirm()
      for (const entryId of scenario.entryIds) {
        expect(scenario.moveTo.moveRequestCount(entryId)).toBe(2)
      }
      for (const entry of scenario.entries) {
        await aliceDrive.row(entry).waitHidden()
      }
      await aliceDrive.openFolder(scenario.destination)
      for (const entry of scenario.entries) {
        await expect(aliceDrive.row(entry).cell).toBeVisible()
      }
    } finally {
      await cleanupMoveScenario(
        scenario.entryIds,
        scenario.sourcePaths,
        scenario.destinationId
      )
    }
  })

  test('keeps successful entries moved when cancelling after a partial success', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)
    const scenario = await createMoveScenario(alicePage, aliceDrive)

    try {
      await scenario.moveTo.failNextMove(scenario.entryIds[1])
      await scenario.moveTo.clickMove()
      await scenario.moveTo.expectPartialResult(1, 1)
      await scenario.moveTo.close()
      await scenario.moveTo.expectSuccessNotification(
        scenario.entries[0],
        scenario.destination
      )

      await aliceDrive.row(scenario.entries[0]).waitHidden()
      await expect(aliceDrive.row(scenario.entries[1]).cell).toBeVisible()
    } finally {
      await cleanupMoveScenario(
        scenario.entryIds,
        scenario.sourcePaths,
        scenario.destinationId
      )
    }
  })
})
