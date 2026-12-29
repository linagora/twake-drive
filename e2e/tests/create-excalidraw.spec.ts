import { setFlags } from '../helpers/flags'
import { USERS } from '../helpers/config'
import { test, expect, stamp } from '../helpers/fixtures'
import { createFolder } from '../helpers/stack'
import { t } from '../helpers/i18n'
import { CreateDocumentPage } from '../pages/CreateDocumentPage'
import { ExcalidrawPage } from '../pages/ExcalidrawPage'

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
    const folderId = await createFolder({
      instance: USERS.alice.instance,
      name: `Drawing ${stamp()}`
    })
    await alicePage.goto(`${USERS.alice.appUrl}/#/folder/${folderId}`)

    await new CreateDocumentPage(alicePage).chooseExcalidraw()
    const excalidraw = new ExcalidrawPage(alicePage)
    await excalidraw.drawRectangle()
    await excalidraw.backToFolderAfterSave()

    const drawing = `${t('Excalidraw.createFileName')}.excalidraw`
    await aliceDrive.row(drawing).open()
    const reopened = new ExcalidrawPage(alicePage)
    await reopened.waitForEditor()
    await reopened.expectNoSelectedShape()

    await reopened.selectRectangleEdge()
    await reopened.expectSelectedShape()
  })
})
