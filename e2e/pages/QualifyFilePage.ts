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

  /** Waits for the write of the type to reach the stack before the caller goes on. */
  async choose(theme: string, item: string): Promise<void> {
    await this.page.getByText(theme, { exact: true }).click()
    const saved = this.page.waitForResponse(
      response =>
        response.request().method() === 'PATCH' &&
        response.url().includes('/files/')
    )
    await this.page.getByText(item, { exact: true }).click()
    await saved
  }

  /** The panel shows the chosen type, the same on screen after a reload. */
  async expectType(item: string): Promise<void> {
    await expect(this.page.getByText(item, { exact: true })).toBeVisible()
  }
}
