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

  /** Returns the id of the note the stack created for the click. */
  async chooseNote(): Promise<string> {
    await this.openAddMenu()
    const created = this.page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        response.url().includes('/notes') &&
        response.ok(),
      { timeout: 30_000 }
    )
    await this.page.getByTestId('create-a-note').click()
    const body = (await (await created).json()) as { data: { id: string } }
    return body.data.id
  }

  /** The row of a file in the folder list, found by its stack id. */
  expectFileInFolder(fileId: string): Promise<void> {
    return expect(this.page.locator(`[data-file-id="${fileId}"]`)).toBeVisible({
      timeout: 30_000
    })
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

  /** The paywall of the Office entry, shown in a dialog when the write flag is
   * off. The copy depends on the plan, so either variant's title is accepted. */
  async expectOfficePaywall(): Promise<void> {
    const dialog = this.page.getByRole('dialog')
    await expect(
      dialog
        .getByText(t('cozy-ui-plus-paywall:onlyOfficePaywall.default.title'), {
          exact: true
        })
        .or(
          dialog.getByText(
            t('cozy-ui-plus-paywall:onlyOfficePaywall.premium.title'),
            { exact: true }
          )
        )
    ).toBeVisible()
  }

  async expectShortcutDialogGone(): Promise<void> {
    await expect(this.page.getByRole('dialog')).toHaveCount(0)
  }
}
