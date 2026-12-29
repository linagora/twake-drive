import type { Locator, Page } from '@playwright/test'

import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** The "create" entries of the Add menu that open a document or a link. */
export class CreateDocumentPage {
  constructor(private readonly page: Page) {}

  private get menu(): Locator {
    return this.page.getByRole('menu')
  }

  async openAddMenu(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('toolbar.menu_create') })
      .click()
    await this.menu.waitFor({ state: 'visible' })
  }

  async chooseNote(): Promise<void> {
    await this.openAddMenu()
    await this.page.getByTestId('create-a-note').click()
  }

  async chooseShortcut(): Promise<void> {
    await this.openAddMenu()
    await this.page.getByTestId('create-a-shortcut').click()
  }

  async chooseExcalidraw(): Promise<void> {
    await this.openAddMenu()
    await this.page.getByTestId('create-an-excalidraw').click()
  }

  /** The Office entry of the Add menu, which opens the paywall when the
   * drive.office.write flag is off. */
  async chooseOfficeText(): Promise<void> {
    await this.openAddMenu()
    await this.menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('toolbar.menu_onlyOffice.text'))}$`)
      })
      .click()
  }

  async fillShortcut(name: string, address: string): Promise<void> {
    const dialog = this.page.getByRole('dialog')
    await dialog.getByLabel(t('Shortcut.url')).fill(address)
    await dialog.getByLabel(t('Shortcut.filename')).fill(name)
    await dialog
      .getByRole('button', {
        name: new RegExp(`^${escapeRegExp(t('Shortcut.create'))}$`)
      })
      .click()
  }

  async expectShortcutDialogGone(): Promise<void> {
    await expect(this.page.getByRole('dialog')).toHaveCount(0)
  }
}
