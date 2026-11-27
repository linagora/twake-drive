import type { Download, Locator, Page } from '@playwright/test'

import { MoveToPage } from './MoveToPage'
import { ShareModalPage } from './ShareModalPage'
import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

export class FileViewerPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  /** The viewer route always contains `/file/<id>` in the URL fragment. */
  async waitForOpen(): Promise<void> {
    await this.page.waitForURL(/\/file\/[^/]+/, { timeout: 10_000 })
  }

  async expectFileName(name: string): Promise<void> {
    await expect(this.page.getByRole('heading', { name })).toBeVisible()
  }

  async expectPdfPage({ editable = true } = {}): Promise<void> {
    await expect(
      this.page.getByTestId('pdfjs-viewer').locator('canvas').first()
    ).toBeVisible()
    const edit = this.page.getByTestId('pdf-edit-button')
    if (editable) await expect(edit).toBeVisible()
    else await expect(edit).toHaveCount(0)
  }

  async expectPdfDownload(): Promise<void> {
    await expect(
      this.page
        .getByRole('button', {
          name: t('cozy-viewer:Viewer.download'),
          exact: true
        })
        .first()
    ).toBeVisible()
    await expect(this.page.getByTestId('pdf-edit-button')).toHaveCount(1)
  }

  async expectThumbnail(name: string): Promise<void> {
    const image = this.page.getByRole('img', { name, exact: true })
    await expect(image).toBeVisible()
    await expect
      .poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0)
  }

  async expectDrivePdfEditorPage(): Promise<void> {
    await expect(
      this.page.locator('.pdf-editor img[src^="blob:"]').first()
    ).toBeVisible({ timeout: 30_000 })
  }

  async editPdf(): Promise<void> {
    await this.page.getByTestId('pdf-edit-button').click()
  }

  async expectTextContent(content: string): Promise<void> {
    await expect(this.page.getByTestId('viewer-plaintext')).toHaveText(content)
  }

  async expectViewerToolbarVisible(): Promise<void> {
    await expect(this.page.getByTestId('viewer-toolbar')).toBeVisible()
  }

  async expectWhoHasAccessWith(members: (string | RegExp)[]): Promise<void> {
    await expect(
      this.page.getByText(t('cozy-viewer:Viewer.panel.sharing'), {
        exact: true
      })
    ).toBeVisible()

    for (const member of members) {
      await expect(this.page.getByText(member).first()).toBeVisible()
    }
  }

  async openMoveTo(): Promise<MoveToPage> {
    await this.chooseFromMenu(t('SelectionBar.moveto'))

    const moveTo = new MoveToPage(this.page)
    await moveTo.waitForOpen()
    return moveTo
  }

  /** The Share button of the toolbar, shown with drive.new-file-viewer-ui. */
  async openShareFromButton(): Promise<ShareModalPage> {
    await this.page
      .getByTestId('viewer-toolbar')
      .getByRole('button', {
        name: t('cozy-viewer:Viewer.share_btn'),
        exact: true
      })
      .click()
    // The viewer is a full-screen dialog of its own
    const modal = new ShareModalPage(
      this.page,
      this.page
        .getByRole('dialog')
        .filter({ hasNot: this.page.getByTestId('viewer-toolbar') })
    )
    await modal.waitForOpen()
    return modal
  }

  /** The returned modal is not awaited, so a caller can assert the route
   * first. */
  async openShareFromMenu(): Promise<ShareModalPage> {
    await this.chooseFromMenu(t('Files.share.cta'))
    return new ShareModalPage(this.page)
  }

  /** The actions (dots) menu has an icon-only trigger; the Download button
   * carries a text label, so restricting to text-less buttons keeps the
   * target stable if cozy-viewer appends a labelled toolbar button. */
  private async chooseFromMenu(label: string): Promise<void> {
    await this.page
      .getByTestId('viewer-toolbar')
      .getByRole('button')
      .filter({ hasNotText: /\S/ })
      .last()
      .click()
    await this.page
      .getByRole('menu')
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(label)}$`, 'i')
      })
      .click()
  }

  async downloadFromMenu(): Promise<Download> {
    const download = this.page.waitForEvent('download')
    await this.chooseFromMenu(t('SelectionBar.download'))
    return download
  }

  async duplicateFromMenu(): Promise<void> {
    await this.chooseFromMenu(t('actions.duplicateTo.label'))
    // The viewer is a dialog too: wait for the picker only
    const confirm = this.page.getByRole('button', {
      name: t('DuplicateModal.confirmLabel')
    })
    await confirm.click()
    await confirm.waitFor({ state: 'hidden' })
  }

  async addToFavoritesFromMenu(): Promise<void> {
    await this.chooseFromMenu(t('favorites.label.add'))
  }

  async openHistoryFromMenu(): Promise<Locator> {
    await this.chooseFromMenu(t('SelectionBar.history'))
    return this.page.getByTestId('history-row-download')
  }

  async trashFromMenu(): Promise<void> {
    await this.chooseFromMenu(t('SelectionBar.trash'))
    const confirm = this.page.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(t('DeleteConfirm.delete'))}$`, 'i')
    })
    await confirm.click()
    await confirm.waitFor({ state: 'hidden' })
  }

  /** Goes to the next file of the list, as the right arrow key of the viewer does. */
  async next(): Promise<void> {
    await this.page.keyboard.press('ArrowRight')
  }

  /** Closes the viewer by navigating back, then waits for the file route to drop. */
  async close(): Promise<void> {
    await this.page.goBack()
    await this.page.waitForURL(url => !/\/file\/[^/]+/.test(url.toString()), {
      timeout: 5_000
    })
  }
}
