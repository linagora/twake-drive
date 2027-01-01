import type { Page } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import type { FileRow } from './FileRow'

/** A file's details panel in the viewer, its Document type, and the picker
 * that sets the type: themes first, then the items of the chosen theme. */
export class QualifyFilePage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** Opens the viewer from the row's Details and qualification item. */
  async openDetails(row: FileRow): Promise<void> {
    const menu = await row.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('actions.infos'))}$`, 'i')
      })
      .click()
    await this.page.waitForURL(/\/file\/[^/]+$/)
  }

  /** The Document type line of the panel, shown while the file has no type. */
  async openDocumentType(): Promise<void> {
    await this.page
      .getByText(t('cozy-viewer:Viewer.panel.qualification.empty.primary'), {
        exact: true
      })
      .click()
  }

  /** Picks a theme, then an item, and waits for the write of the type on the
   * file to reach the stack before the caller goes on. */
  async choose({
    fileId,
    theme,
    item
  }: {
    fileId: string
    theme: string
    item: string
  }): Promise<void> {
    await this.page.getByText(theme, { exact: true }).click()
    const saved = this.page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        response.url().includes(`/files/${fileId}/versions`)
    )
    await this.page.getByText(item, { exact: true }).click()
    await saved
  }

  /** The panel shows the chosen type. Its label is cut in the middle with
   * bidi marks, so the marks are allowed between every character. */
  async expectType(item: string): Promise<void> {
    const pattern = [...item].map(char => escapeRegExp(char)).join('\u200e*')
    await expect(
      this.page.getByText(new RegExp(`^\\u200e*${pattern}\\u200e*$`))
    ).toBeVisible()
  }
}
