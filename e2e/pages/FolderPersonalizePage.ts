import type { Locator, Page } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import type { FileRow } from './FileRow'

/** The "Personalize folder" dialog: its colours, its icons and Apply. */
export class FolderPersonalizePage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  get dialog(): Locator {
    return this.page
      .getByRole('dialog')
      .filter({ hasText: t('FolderCustomizer.title') })
  }

  /** Opens the dialog from the row's own menu. */
  async open(row: FileRow): Promise<void> {
    const menu = await row.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(
          `^${escapeRegExp(t('actions.personalizeFolder.label'))}$`,
          'i'
        )
      })
      .click()
    await expect(this.dialog).toBeVisible()
  }

  /** ColorList buttons are named by their colour and report it with aria-pressed. */
  colorButton(color: string): Locator {
    return this.dialog.getByLabel(color, { exact: true })
  }

  async pickColor(color: string): Promise<void> {
    await this.colorButton(color).click()
  }

  async showIcons(): Promise<void> {
    await this.dialog
      .getByRole('tab', { name: t('FolderCustomizer.tabs.icons'), exact: true })
      .click()
  }

  /** The icons of the main grid. Recent icons, when any, form a grid above it. */
  iconTiles(): Locator {
    return this.dialog.getByRole('list').last().getByRole('button')
  }

  async pickIcon(index: number): Promise<void> {
    await this.iconTiles().nth(index).click()
  }

  /** Index of the icon tile the picker marks as selected, -1 when none. */
  async selectedIconIndex(): Promise<number> {
    return this.iconTiles().evaluateAll(tiles =>
      tiles.findIndex(
        tile => (tile as HTMLElement).style.backgroundColor !== ''
      )
    )
  }

  async apply(): Promise<void> {
    await this.dialog
      .getByRole('button', { name: t('FolderCustomizer.apply'), exact: true })
      .click()
    await expect(this.dialog).toBeHidden()
  }
}
