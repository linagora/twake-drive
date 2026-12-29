import type { Page } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import type { FileRow } from './FileRow'

/** The "Categorize" action of a file's menu and its theme and item picker. */
export class QualifyFilePage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  async open(row: FileRow): Promise<void> {
    const menu = await row.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('SelectionBar.qualify'))}$`, 'i')
      })
      .click()
  }

  /** The picker lists themes, then the items of the theme chosen. */
  async choose(theme: string, item: string): Promise<void> {
    await this.page.getByText(theme, { exact: true }).click()
    await this.page.getByText(item, { exact: true }).click()
  }

  /** Once qualified, the row's menu offers to re-categorize it and shows the item. */
  async expectQualifiedAs(row: FileRow, item: string): Promise<void> {
    await expect
      .poll(async () => (await row.menuItems()).join('\n'))
      .toContain(t('Scan.requalify'))
    await expect
      .poll(async () => (await row.menuItems()).join('\n'))
      .toContain(item)
  }
}
