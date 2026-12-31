import { copyFile } from 'fs/promises'
import path from 'path'

import { USERS } from '../helpers/config'
import { test, expect, stamp, safeUnlink } from '../helpers/fixtures'
import { createFile, createFolder } from '../helpers/stack'
import { SidebarPage } from '../pages/SidebarPage'

const FIXTURE = path.resolve(__dirname, '..', 'fixtures', 'sample.txt')
const ALICE_ROOT = `${USERS.alice.appUrl}/#/folder`

test.describe('Folder CRUD', () => {
  test('creates a folder via the Add menu', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const name = `Folder ${stamp()}`
    await aliceDrive.createFolder(name)
    await expect(aliceDrive.row(name).cell).toBeVisible()
  })

  test('creates a folder via the right-click context menu', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    // Enter a fresh, empty folder so the right-click opens the AddMenu on blank
    // space instead of a file row's context menu.
    const parent = `CtxParent ${stamp()}`
    await aliceDrive.createFolder(parent)
    await aliceDrive.row(parent).open()
    await alicePage.waitForURL(/\/folder\/[^/]+$/)

    const child = `CtxFolder ${stamp()}`
    await aliceDrive.createFolderViaContextMenu(child)
    await expect(aliceDrive.row(child).cell).toBeVisible()
  })

  test('renames a folder via the row action menu', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const original = `Old ${stamp()}`
    const renamed = `Renamed ${stamp()}`
    await aliceDrive.createFolder(original)
    await aliceDrive.row(original).rename(renamed)
    await expect(aliceDrive.row(renamed).cell).toBeVisible()
  })

  test('renames a file via the row action menu', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const original = `file-${stamp()}.txt`
    const renamed = `renamed-${stamp()}.txt`
    const filePath = path.join(path.dirname(FIXTURE), original)
    await copyFile(FIXTURE, filePath)
    try {
      await aliceDrive.uploadFiles(filePath)
      await aliceDrive.row(original).waitVisible()
      await aliceDrive.row(original).rename(renamed)
      await expect(aliceDrive.virtualRow(renamed)).toHaveAttribute(
        'draggable',
        'true'
      )
    } finally {
      await safeUnlink(filePath)
    }
  })

  test('places the caret and selects text with the mouse during rename', async ({
    alicePage,
    aliceDrive
  }) => {
    const instance = USERS.alice.instance
    const parentId = await createFolder({ instance, name: `Rename ${stamp()}` })
    const name = 'Quarterly report.txt'
    const destination = 'Archive'
    await createFile({ instance, parentId, name, content: name })
    const archiveId = await createFolder({
      instance,
      parentId,
      name: destination
    })
    await alicePage.goto(`${ALICE_ROOT}/${parentId}`)
    const input = await aliceDrive.row(name).startRename()
    const selectedText = (): Promise<string> =>
      input.evaluate((field: HTMLInputElement) =>
        field.value.slice(field.selectionStart!, field.selectionEnd!)
      )

    expect(await selectedText()).toBe(name.slice(0, -4))
    // In Chromium on Linux, dragging 1px inside the selection can leave it intact.
    // Click on the boundary after "Quar", measured with the field's own font
    const caretX = await input.evaluate((field: HTMLInputElement) => {
      const style = getComputedStyle(field)
      const context = document.createElement('canvas').getContext('2d')!
      context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      return parseFloat(style.paddingLeft) + context.measureText('Quar').width
    })
    await input.click({ position: { x: caretX, y: 12 } })
    expect(await selectedText()).toBe('')
    await input.pressSequentially('#')
    expect(await input.inputValue()).toBe(`Quar#${name.slice(4)}`)
    await input.press('Backspace')

    await input.dragTo(input, {
      sourcePosition: { x: 8, y: 12 },
      targetPosition: { x: 34, y: 12 }
    })
    expect(await selectedText()).toMatch(/^[a-z]+$/i)

    await input.dblclick({ position: { x: 25, y: 12 } })
    expect((await selectedText()).trimEnd()).toBe('Quarterly')

    await input.press('Home')
    await input.click({ modifiers: ['Shift'], position: { x: 34, y: 12 } })
    expect(await selectedText()).toMatch(/^Q[a-z]+$/)

    await input.press('Escape')
    await aliceDrive.dragRowOnto(name, destination)
    await aliceDrive.row(name).waitHidden()
    await alicePage.goto(`${ALICE_ROOT}/${archiveId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()
  })

  test('moves a folder into a sibling folder', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const target = `Destination ${stamp()}`
    const moved = `Movable ${stamp()}`
    await aliceDrive.createFolder(target)
    await aliceDrive.createFolder(moved)
    await aliceDrive.row(moved).moveTo(target)
    await aliceDrive.row(moved).waitHidden()
    await aliceDrive.row(target).open()
    await alicePage.waitForURL(/\/folder\/[^/]+$/)
    await expect(aliceDrive.row(moved).cell).toBeVisible()
  })

  test('duplicates a file via the row action menu', async ({
    alicePage,
    aliceDrive
  }) => {
    // Folder duplication isn't a feature (see actions/components/duplicateTo —
    // displayCondition gates the entry on `isFile(...)`); upload a file first.
    await alicePage.goto(ALICE_ROOT)

    const fileName = `dup-${stamp()}.txt`
    const stem = fileName.replace(/\.txt$/, '')
    const filePath = path.join(path.dirname(FIXTURE), fileName)
    await copyFile(FIXTURE, filePath)
    try {
      await aliceDrive.uploadFiles(filePath)
      await aliceDrive.row(fileName).waitVisible()
      await aliceDrive.row(fileName).duplicate()
      // cozy-drive auto-renames the copy ("dup-XXX (2).txt"); match by stem.
      await expect(aliceDrive.matching(stem)).toHaveCount(2, {
        timeout: 10_000
      })
    } finally {
      await safeUnlink(filePath)
    }
  })

  test('deletes a folder to trash and restores it', async ({
    alicePage,
    aliceDrive
  }) => {
    await alicePage.goto(ALICE_ROOT)

    const sidebar = new SidebarPage(alicePage)
    const name = `Trashable ${stamp()}`

    await aliceDrive.createFolder(name)
    await aliceDrive.row(name).sendToTrash()

    await sidebar.goToTrash()
    await alicePage.waitForURL(/\/trash/)
    await aliceDrive.row(name).waitVisible()

    await aliceDrive.row(name).restore()
    await alicePage.goto(ALICE_ROOT)
    await aliceDrive.row(name).waitVisible()
  })
})
