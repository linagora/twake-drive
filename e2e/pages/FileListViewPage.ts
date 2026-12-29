import type { Locator, Page } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

export type ViewMode = 'list' | 'grid'

/** The list and grid toggle above a folder, and the header of its columns. */
export class FileListViewPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  viewToggle(mode: ViewMode): Locator {
    const label =
      mode === 'grid' ? 'table.head_view_grid' : 'table.head_view_list'
    return this.page.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(t(label))}$`, 'i')
    })
  }

  /** Switches the view only when it is not on display already. Waits for the
   * preference to be saved, and fails if the stack refused it, so that a
   * reload or a later switch does not interrupt or hide the write. */
  async switchTo(mode: ViewMode): Promise<void> {
    const toggle = this.viewToggle(mode)
    if ((await toggle.getAttribute('aria-pressed')) === 'true') return
    const saved = this.page.waitForResponse(
      response =>
        response.url().includes('io.cozy.files.settings') &&
        ['POST', 'PUT'].includes(response.request().method())
    )
    await toggle.click()
    expect((await saved).ok()).toBe(true)
  }

  /** The grid card of a folder or file, by its id. The list rows carry the
   * same data-file-id, so only a card with its file name is kept. */
  thumbnail(id: string): Locator {
    return this.page
      .locator(`[data-file-id="${id}"]`)
      .filter({ has: this.page.getByTestId('fil-file-filename-and-ext') })
  }

  /** The name a grid card shows for a file. */
  gridName(id: string): Locator {
    return this.thumbnail(id).getByTestId('fil-file-filename-and-ext')
  }

  /** Opens a folder from its grid card by a double click. */
  async openFromGrid(id: string): Promise<void> {
    await expect(this.thumbnail(id)).toBeVisible()
    await this.thumbnail(id).dblclick()
  }

  async expectView(mode: ViewMode): Promise<void> {
    await expect(this.viewToggle(mode)).toHaveAttribute('aria-pressed', 'true')
  }

  /** Clicking the Name header sorts by name; each further click reverses it.
   * The header's name gains a "sorted" suffix after the first click, so it is
   * matched by its start. */
  async sortByName(): Promise<void> {
    await this.page
      .getByText(new RegExp(`^${escapeRegExp(t('table.head_name'))}`))
      .first()
      .click()
  }

  /** The ids of the rows of the folder on display, in their order. The
   * desktop table is virtualized and shows names only in titles, so ids are
   * what identifies a row. */
  async listedIds(): Promise<string[]> {
    return this.page
      .locator('[data-file-id]')
      .evaluateAll(rows =>
        rows.map(row => row.getAttribute('data-file-id') ?? '')
      )
  }

  /** Selects every row of the folder on display, as Ctrl+A. */
  async selectAll(): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+a')
  }

  async copySelection(): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+c')
  }

  /** Pastes the copied items into the folder on display and waits for the
   * alert that counts them. */
  async pasteCopied(count: number): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+v')
    await expect(
      this.page
        .getByRole('alert')
        .filter({ hasText: t('alert.items_pasted', { count }) })
    ).toBeVisible()
  }
}
