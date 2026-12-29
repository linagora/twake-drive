import type { Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** Corners of the rectangle the spec draws, in canvas pixels. The scene keeps
 * its scroll and zoom in the saved file, so the same pixels hit it again
 * after the drawing is reopened in the same viewport. */
export const RECTANGLE = { left: 240, top: 180, right: 420, bottom: 300 }

/** The Excalidraw editor of a drawing. The drawing is a canvas, so the spec
 * reads it through the shape's properties panel, which the editor renders in
 * the DOM only while a shape is selected. */
export class ExcalidrawPage {
  constructor(private readonly page: Page) {}

  private get canvas() {
    return this.page.locator('canvas.interactive')
  }

  private get selectedShapePanel() {
    return this.page.locator('.selected-shape-actions')
  }

  async waitForEditor(): Promise<void> {
    await expect(this.canvas).toBeVisible({ timeout: 30_000 })
  }

  async drawRectangle(): Promise<void> {
    const box = await this.canvasBox()
    await this.page.keyboard.press('r')
    await this.page.mouse.move(box.x + RECTANGLE.left, box.y + RECTANGLE.top)
    await this.page.mouse.down()
    await this.page.mouse.move(
      box.x + RECTANGLE.right,
      box.y + RECTANGLE.bottom,
      {
        steps: 10
      }
    )
    await this.page.mouse.up()
  }

  async expectNoSelectedShape(): Promise<void> {
    await expect(this.selectedShapePanel).toHaveCount(0)
  }

  /** Clicks the left edge of the rectangle, the stroke that selects it. */
  async selectRectangleEdge(): Promise<void> {
    const box = await this.canvasBox()
    const middle = (RECTANGLE.top + RECTANGLE.bottom) / 2
    await this.page.mouse.click(box.x + RECTANGLE.left, box.y + middle)
  }

  async expectSelectedShape(): Promise<void> {
    await expect(this.selectedShapePanel).toBeVisible()
  }

  /** The back button forces the autosave before the editor closes; the save
   * must reach the stack before the drawing is reopened. */
  async backToFolderAfterSave(): Promise<void> {
    const saved = this.page.waitForResponse(
      response =>
        response.request().method() === 'PUT' &&
        response.url().includes('/files/') &&
        response.ok(),
      { timeout: 30_000 }
    )
    await this.page
      .getByRole('button', { name: t('button.back') })
      .first()
      .click()
    await saved
    await this.page.waitForURL(/#\/folder\/[^/]+$/)
  }

  private async canvasBox(): Promise<{ x: number; y: number }> {
    await this.waitForEditor()
    const box = await this.canvas.boundingBox()
    if (!box) throw new Error('The Excalidraw canvas has no bounding box')
    return box
  }
}
