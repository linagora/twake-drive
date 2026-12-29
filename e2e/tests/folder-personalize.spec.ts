import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFolder, fetchFileMetadataByPath } from '../helpers/stack'
import { FileListViewPage } from '../pages/FileListViewPage'
import { FolderPersonalizePage } from '../pages/FolderPersonalizePage'

const ALICE = USERS.alice

// A colour of the palette of cozy-ui's ColorList, named by its hex value.
const COLOR = '#E0465C'
// The fourth icon of the main grid, stored as its name
const ICON_TILE = 3

test.describe('Folder personalization', () => {
  test('keeps the colour and the icon of a folder after a reload', async ({
    alicePage,
    aliceDrive
  }) => {
    const parent = `Personalize ${stamp()}`
    const parentId = await createFolder({
      instance: ALICE.instance,
      name: parent
    })
    const name = `Coloured ${stamp()}`
    const folderId = await createFolder({
      instance: ALICE.instance,
      name,
      parentId
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const personalize = new FolderPersonalizePage(alicePage)
    await personalize.open(aliceDrive.row(name))
    await personalize.pickColor(COLOR)
    await personalize.showIcons()
    await personalize.pickIcon(ICON_TILE)
    const chosen = await personalize.renderedDecoration(personalize.dialog)
    await personalize.apply()

    await alicePage.reload()
    await expect(aliceDrive.row(name).cell).toBeVisible()
    await expect
      .poll(() => personalize.renderedDecoration(aliceDrive.virtualRow(name)))
      .toEqual(chosen)

    const view = new FileListViewPage(alicePage)
    try {
      await view.switchTo('grid')
      await expect
        .poll(() => personalize.renderedDecoration(view.thumbnail(folderId)))
        .toEqual(chosen)
    } finally {
      await view.switchTo('list')
    }

    const stored = await fetchFileMetadataByPath({
      instance: ALICE.instance,
      path: `/${parent}/${name}`
    })
    expect(stored.data?.attributes.metadata?.decorations?.color).toBe(COLOR)
    expect(stored.data?.attributes.metadata?.decorations?.icon).toBe('Album')

    await personalize.open(aliceDrive.row(name))
    await expect(personalize.colorButton(COLOR)).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })
})
