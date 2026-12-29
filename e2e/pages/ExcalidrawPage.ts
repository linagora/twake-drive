import type { Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** Corners of the rectangle the spec draws, in canvas pixels. The saved file
 * keeps no scroll or zoom, so a reopened drawing starts from the default view:
 * the same pixels hit the rectangle again in the same viewport. */
export const RECTANGLE = { left: 240, top: 180, right: 420, bottom: 300 }

/** The Excalidraw editor of a drawing. The drawing is a canvas, so the spec
 * checks it in two places: the saved file, which holds the shapes, and the
 * selected-shape panel, which the editor renders in the DOM while a shape is
 * selected. expectNoSelectedShape only checks that this panel is absent. */
export class ExcalidrawPage {
  constructor(private readonly page: Page) {}

  private get canvas() {
    return this.page.locator('canvas.interactive')
  }

  /** The panel's box. Its section wraps no size of its own, so Playwright
   * reads the section as hidden even while the panel is on screen. */
  private get selectedShapePanel() {
    return this.page.locator('.selected-shape-actions .Island')
  }

  async waitForEditor(): Promise<void> {
    await expect(this.canvas).toBeVisible({ timeout: 30_000 })
  }

  async drawRectangle(): Promise<void> {
    const box = await this.canvasBox()
    await this.page
      .locator('label', { has: this.page.getByTestId('toolbar-rectangle') })
      .click()
    await expect(this.page.getByTestId('toolbar-rectangle')).toBeChecked()
    await this.page.mouse.move(box.x + RECTANGLE.left, box.y + RECTANGLE.top)
    await this.page.mouse.down()
    await this.page.mouse.move(
      box.x + RECTANGLE.right,
      box.y + RECTANGLE.bottom,
      { steps: 10 }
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

  /** The back button forces the autosave before the editor closes. */
  async backToFolder(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('button.back') })
      .first()
      .click()
    await this.page.waitForURL(/#\/folder\/[^/]+$/)
    // The Create menu opens again after a document created with it, see
    // linagora/twake-drive#4328; it covers the file row until it is closed.
    const menu = this.page.getByRole('menu')
    const reopened = await menu
      .waitFor({ state: 'visible', timeout: 2_000 })
      .then(() => true)
      .catch((err: Error) => {
        if (err.name === 'TimeoutError') return false
        throw err
      })
    if (!reopened) return
    await this.page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
  }

  private async canvasBox(): Promise<{ x: number; y: number }> {
    await this.waitForEditor()
    const box = await this.canvas.boundingBox()
    if (!box) throw new Error('The Excalidraw canvas has no bounding box')
    return box
  }
}
