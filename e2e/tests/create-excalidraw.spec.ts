import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import { setFlags } from '../helpers/flags'
import {
  createFolder,
  fetchFileContent,
  fetchFileMetadataByPath
} from '../helpers/stack'
import { t } from '../helpers/i18n'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'
import { ExcalidrawPage } from '../pages/ExcalidrawPage'

/** The types of the drawn shapes in a saved .excalidraw file, deleted ones
 * left out. */
const savedShapeTypes = (content: string): string[] =>
  (JSON.parse(content).elements as { type: string; isDeleted: boolean }[])
    .filter(element => !element.isDeleted)
    .map(element => element.type)

test.describe('Create an Excalidraw drawing', () => {
  test.beforeAll(() => {
    setFlags(USERS.alice.instance, { 'drive.excalidraw.enabled': true })
  })

  test.afterAll(() => {
    setFlags(USERS.alice.instance, { 'drive.excalidraw.enabled': false })
  })

  test('draws a rectangle, reopens the drawing and finds the shape', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderName = `Drawing ${stamp()}`
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: folderName
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)

    await new CreateDocumentPage(alicePage).chooseExcalidraw()
    const excalidraw = new ExcalidrawPage(alicePage)
    await excalidraw.drawRectangle()
    await excalidraw.backToFolder()

    const drawing = `${t('Excalidraw.createFileName')}.excalidraw`
    const { data: file } = await fetchFileMetadataByPath({
      instance: USERS.alice.instance,
      path: `/${folderName}/${drawing}`
    })
    if (!file) throw new Error(`No drawing at ${folderName}/${drawing}`)
    const fileId = file.id
    await expect(async () => {
      const content = await fetchFileContent({
        instance: USERS.alice.instance,
        fileId
      })
      expect(savedShapeTypes(content)).toEqual(['rectangle'])
    }).toPass({ timeout: 30_000 })

    await aliceDrive.row(drawing).open()
    const reopened = new ExcalidrawPage(alicePage)
    await reopened.waitForEditor()
    await reopened.expectNoSelectedShape()

    await reopened.selectRectangleEdge()
    await reopened.expectSelectedShape()
  })
})
