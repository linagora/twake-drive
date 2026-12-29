import { USERS } from '../helpers/config'
import { expect, stamp, test } from '../helpers/fixtures'
import { createFolder, fetchFileMetadataByPath } from '../helpers/stack'
import { FolderPersonalizePage } from '../pages/FolderPersonalizePage'

const ALICE = USERS.alice

// A colour of the palette of cozy-ui's ColorList, named by its hex value.
const COLOR = '#E0465C'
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
    await createFolder({ instance: ALICE.instance, name, parentId })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${parentId}`)
    await expect(aliceDrive.row(name).cell).toBeVisible()

    const personalize = new FolderPersonalizePage(alicePage)
    await personalize.open(aliceDrive.row(name))
    await personalize.pickColor(COLOR)
    await personalize.showIcons()
    await personalize.pickIcon(ICON_TILE)
    await personalize.apply()

    await alicePage.reload()
    await expect(aliceDrive.row(name).cell).toBeVisible()

    // The saved decorations of this folder, on the stack
    const stored = await fetchFileMetadataByPath({
      instance: ALICE.instance,
      path: `/${parent}/${name}`
    })
    expect(stored.data?.attributes.metadata?.decorations?.color).toBe(COLOR)
    expect(stored.data?.attributes.metadata?.decorations?.icon).toEqual(
      expect.any(String)
    )

    // The dialog of this folder shows the saved colour
    await personalize.open(aliceDrive.row(name))
    await expect(personalize.colorButton(COLOR)).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })
})
