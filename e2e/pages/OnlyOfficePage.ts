import type { FrameLocator, Locator, Page } from '@playwright/test'

import type { FileRow } from './FileRow'
import { ShareModalPage } from './ShareModalPage'
import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

declare global {
  interface Window {
    __officeDocumentReady?: boolean
  }
}

export class OnlyOfficePage {
  constructor(private readonly page: Page) {}

  /** The Word editor shows its page count before fetching the document. */
  async watchDocumentReady(): Promise<void> {
    await this.page.addInitScript(() => {
      let api: Record<string, unknown> | undefined
      Object.defineProperty(window, 'DocsAPI', {
        configurable: true,
        get: () => api,
        set: (value: Record<string, unknown>) => {
          let editor: unknown
          Object.defineProperty(value, 'DocEditor', {
            configurable: true,
            get: () => editor,
            set: (Original: new (id: string, config: object) => object) => {
              const Wrapped = function (
                id: string,
                config: { events?: Record<string, unknown> }
              ): object {
                const ownHandler = config.events?.onDocumentReady
                config.events = {
                  ...config.events,
                  onDocumentReady: (...args: unknown[]) => {
                    window.__officeDocumentReady = true
                    if (typeof ownHandler === 'function') ownHandler(...args)
                  }
                }
                return new Original(id, config)
              }
              editor = Object.assign(Wrapped, Original)
            }
          })
          api = value
        }
      })
    })
  }

  async expectEditorOpen(timeout?: number): Promise<void> {
    await expect(this.page.locator('iframe[name="frameEditor"]')).toBeVisible({
      timeout
    })
  }

  /** Waits for the document itself, once watchDocumentReady is set. */
  async waitForDocumentReady(): Promise<void> {
    await expect
      .poll(
        () => this.page.evaluate(() => window.__officeDocumentReady === true),
        { timeout: 90_000 }
      )
      .toBe(true)
  }

  async enterPdfEditingMode(): Promise<void> {
    await this.editor.getByRole('button', { name: /Edit\s*PDF/i }).click({
      timeout: 90_000
    })
    await expect(
      this.editor.getByRole('button', { name: 'Editing', exact: true })
    ).toBeVisible()
  }

  /** The Share button of the toolbar of Drive above the editor. */
  async openShareModal(): Promise<ShareModalPage> {
    await this.page.getByTestId('onlyoffice-sharing-button').click()
    // The editor is a full-screen dialog of its own
    const modal = new ShareModalPage(
      this.page,
      this.page
        .getByRole('dialog')
        .filter({ hasNot: this.page.locator('iframe[name="frameEditor"]') })
    )
    await modal.waitForOpen()
    return modal
  }

  async openFromRow(row: FileRow, fileId: string): Promise<void> {
    type Config = {
      data: { attributes: { onlyoffice: { documentType: string } } }
    }
    let body: Config | null = null
    // The body of a response whose page has navigated since is gone: wait
    // for one that can still be read
    const configResponse = this.page.waitForResponse(
      async response => {
        if (!response.url().includes(`/office/${fileId}/open`)) return false
        body = (await response.json().catch(() => null)) as Config | null
        return body !== null || !response.ok()
      },
      { timeout: 60_000 }
    )

    await row.open()
    await expect(this.page).toHaveURL(
      new RegExp(`/onlyoffice/${escapeRegExp(fileId)}`)
    )

    const response = await configResponse
    expect(response.ok()).toBe(true)
    expect(body!.data.attributes.onlyoffice.documentType).toBe('word')

    await expect(this.page.getByTestId('onlyoffice-title')).toBeVisible()
    await expect(this.page.locator('iframe[name="frameEditor"]')).toBeVisible({
      timeout: 90_000
    })
    await expect(
      this.page
        .frameLocator('iframe[name="frameEditor"]')
        .getByText('Page 1 of 1')
    ).toBeVisible({ timeout: 90_000 })
  }

  /** Shown when the file changes on the stack while it is being edited. */
  get divergedNotice(): Locator {
    return this.page.getByText(t('FileDivergedModal.title'), { exact: true })
  }

  private get editor(): FrameLocator {
    return this.page.frameLocator('iframe[name="frameEditor"]')
  }

  /** Wait for a text document to load, and answer the name prompt the
   * editor shows once per browser for collaboration. */
  async waitForTextEditor(userName: string): Promise<void> {
    await expect(this.editor.getByText('Page 1 of 1')).toBeVisible({
      timeout: 90_000
    })
    const nameInput = this.editor.locator('#id-dlg-username-caption input')
    const asked = await nameInput
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch((err: Error) => {
        if (err.name === 'TimeoutError') return false
        throw err
      })
    if (!asked) return
    await nameInput.fill(userName)
    await nameInput.press('Enter')
    await expect(nameInput).toBeHidden()
  }

  /** "All changes saved" only means the Document Server has the edit: the
   * stack gets it through the save callback once the editor is closed. */
  async type(text: string): Promise<void> {
    await this.page.keyboard.type(text, { delay: 30 })
    await expect(this.editor.getByText('All changes saved')).toBeVisible({
      timeout: 30_000
    })
  }

  async backToViewer(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('button.back') })
      .first()
      .click()
  }

  async back(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('button.back') })
      .first()
      .click()
    await this.page.waitForURL(/#\/folder\/[^/]+$/)
    // The Create menu opens again after a document created with it, see
    // linagora/twake-drive#4328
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

  /** Shown when the file goes to the Bin while it is being edited. */
  get deletedNotice(): Locator {
    return this.page.getByText(t('FileDeletedModal.title'), { exact: true })
  }

  async restoreDeletedFile(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('FileDeletedModal.confirm') })
      .click()
    await this.deletedNotice.waitFor({ state: 'hidden' })
  }
}
