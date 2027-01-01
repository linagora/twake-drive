import type { Download, Page, Locator } from '@playwright/test'

import { HistoryModalPage } from './HistoryModalPage'
import { MoveToPage } from './MoveToPage'
import { ShareModalPage } from './ShareModalPage'
import type { FileListRequests } from '../helpers/fileListRequests'
import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

import { DOUBLE_CLICK_DELAY } from '@/hooks/useOnLongPress/constants'

interface ConfirmDialog {
  button: RegExp
  /** `required`: the dialog always shows up. `optional`: only confirm when
   * a dialog appears within a short grace window (some actions skip the
   * dialog when there's nothing to warn about). */
  wait: 'required' | 'optional'
  /** Text the dialog must show before it is confirmed. */
  title?: string
}

type FileRowOptions = {
  page: Page
  fileList: Locator
  name: string
  fileRequests: FileListRequests
}

const OPTIONAL_DIALOG_TIMEOUT = 2_000

/**
 * Handle for a single row in the Drive file list. Returned from
 * `DrivePage.row(name)` so per-name action methods need only the values
 * specific to the action — the row already knows which file it is.
 *
 * Note: every menuitem regex below assumes the UI is in English.
 */
export class FileRow {
  private readonly anchored: RegExp

  private readonly page: Page
  private readonly fileList: Locator
  private readonly name: string
  private readonly fileRequests: FileListRequests

  constructor({ page, fileList, name, fileRequests }: FileRowOptions) {
    this.page = page
    this.fileList = fileList
    this.name = name
    this.fileRequests = fileRequests
    this.anchored = new RegExp(`^${escapeRegExp(name)}$`)
  }

  /** Locator for the row's filename cell — exposed so tests can assert
   * visibility / count without going through a wrapper method. Anchored
   * so similar names ("Folder 1" vs "Folder 12") don't collide. */
  get cell(): Locator {
    return this.fileList
      .getByTestId('fil-file-filename-and-ext')
      .filter({ hasText: this.anchored })
      .or(
        this.fileList
          .locator('[data-file-id]')
          .getByTitle(this.name, { exact: true })
      )
  }

  private get rowEl(): Locator {
    return this.cell.locator(
      `xpath=ancestor::*[.//button[@aria-label="${t('Toolbar.more')}"]][1]`
    )
  }

  async waitVisible(opts?: { timeout?: number }): Promise<void> {
    let startedFromCurrentPosition = false
    await expect
      .poll(
        async (): Promise<number> => {
          const cell = this.cell.first()
          if ((await cell.count()) === 0) {
            if (startedFromCurrentPosition) await this.scrollNextViewport()
            else {
              await this.scrollFileListToTop()
              startedFromCurrentPosition = true
            }
            return 0
          }

          try {
            await cell.scrollIntoViewIfNeeded()
            return (await cell.isVisible()) ? 1 : 0
          } catch {
            return 0
          }
        },
        { intervals: [50], timeout: opts?.timeout ?? 10_000 }
      )
      .toBe(1)
  }

  private async scrollFileListToTop(): Promise<void> {
    const scroller = this.fileList.locator(
      'xpath=ancestor::*[@data-testid="virtuoso-scroller"][1]'
    )
    if ((await scroller.count()) === 0) return
    await scroller.evaluate((element: HTMLElement) => {
      element.scrollTop = 0
    })
  }

  private async scrollNextViewport(): Promise<void> {
    const scroller = this.fileList.locator(
      'xpath=ancestor::*[@data-testid="virtuoso-scroller"][1]'
    )
    if ((await scroller.count()) === 0) return
    await scroller.evaluate((element: HTMLElement) => {
      const maxScrollTop = element.scrollHeight - element.clientHeight
      element.scrollTop =
        element.scrollTop >= maxScrollTop
          ? 0
          : Math.min(
              element.scrollTop +
                Math.max(1, Math.floor(element.clientHeight / 2)),
              maxScrollTop
            )
    })
  }

  /** The parent folder a list with paths (Recents) shows under the name. */
  async expectParentFolder(name: string): Promise<void> {
    // MidEllipsis puts invisible U+200E marks in the text
    await expect
      .poll(async () => (await this.cell.textContent())?.replace(/\u200e/g, ''))
      .toContain(name)
  }

  /** Check all list pages: unmounted rows can still contain the file. */
  async waitHidden(opts?: { timeout?: number }): Promise<void> {
    const timeout: number = opts?.timeout ?? 10_000
    const scroller: Locator = this.fileList
      .locator('xpath=ancestor::*[@data-testid="virtuoso-scroller"][1]')
      .or(this.fileList.getByTestId('fil-content-body'))
      .or(this.fileList.and(this.page.getByTestId('empty-folder')))
      .first()
    const waitForRows = async (): Promise<void> => {
      await this.page.evaluate(
        () =>
          new Promise<void>(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          })
      )
    }
    const isAtEnd = async (): Promise<boolean> =>
      scroller.evaluate(
        (element: HTMLElement) =>
          element.scrollTop + element.clientHeight >= element.scrollHeight - 1
      )

    await expect(async () => {
      await this.fileList.waitFor({ state: 'visible', timeout })
      await this.page
        .getByTestId('empty-folder')
        .or(
          this.fileList.locator(
            '[data-file-id], [data-testid="fil-file-filename-and-ext"]'
          )
        )
        .first()
        .waitFor({ state: 'attached', timeout })
      const scrollTop: number = await scroller.evaluate(
        (element: HTMLElement) => element.scrollTop
      )
      let scannedRevision: number = this.fileRequests.revision
      try {
        await scroller.evaluate((element: HTMLElement) => {
          element.scrollTop = 0
        })
        while (true) {
          await waitForRows()
          expect(
            await this.cell.count(),
            `Expected file "${this.name}" to be absent`
          ).toBe(0)
          if (await isAtEnd()) {
            // Wait for pagination, not DataProxy's long-lived script requests.
            await expect
              .poll(() => this.fileRequests.pending.size, {
                intervals: [50],
                timeout
              })
              .toBe(0)
            await waitForRows()
            expect(
              await this.cell.count(),
              `Expected file "${this.name}" to be absent`
            ).toBe(0)
            const reachedEnd: boolean = await isAtEnd()
            // New folders can be sorted into an already scanned viewport.
            if (scannedRevision !== this.fileRequests.revision) {
              scannedRevision = this.fileRequests.revision
              await scroller.evaluate((element: HTMLElement) => {
                element.scrollTop = 0
              })
              continue
            }
            if (reachedEnd && this.fileRequests.pending.size === 0) return
          }
          await scroller.evaluate((element: HTMLElement) => {
            element.scrollTop += Math.max(
              1,
              Math.floor(element.clientHeight / 2)
            )
          })
        }
      } finally {
        await scroller.evaluate((element: HTMLElement, top: number) => {
          element.scrollTop = top
        }, scrollTop)
        await waitForRows()
      }
    }).toPass({ intervals: [100], timeout })
  }

  async isNewSharingShortcut(): Promise<boolean> {
    return this.rowEl
      .getByLabel(t('table.row_sharing_shortcut_aria_label'))
      .isVisible()
  }

  async fileId(): Promise<string> {
    const href = await this.rowEl.getByRole('link').first().getAttribute('href')
    const fileId = href?.match(
      /\/(?:file|onlyoffice)\/(?:[^/?#]+\/)?([^/?#]+)/
    )?.[1]
    if (!fileId) throw new Error(`No file id found for ${this.name}`)
    return fileId
  }

  async select(): Promise<void> {
    await this.waitVisible()
    await this.rowEl
      .getByRole('link')
      .first()
      .click({ modifiers: ['ControlOrMeta'] })
  }

  async menuItems(): Promise<string[]> {
    const menu = await this.openMenu()
    await menu.getByRole('menuitem').first().waitFor()
    const items = await menu.getByRole('menuitem').allInnerTexts()
    await this.page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    return items.map(item => item.trim())
  }

  async open(): Promise<void> {
    await this.waitVisible()
    const link = this.rowEl.getByRole('link').first()
    // FileOpener uses cozy-ui's desktop breakpoint, not touch capability.
    const isDesktop: boolean = await this.page.evaluate(
      () => window.matchMedia('(min-width: 1024px)').matches
    )
    if (!isDesktop) {
      await link.click()
      return
    }
    // Virtuoso can reuse a row whose last click just opened its parent.
    await this.page.waitForTimeout(DOUBLE_CLICK_DELAY)
    await link.dblclick()
  }

  async openOnMobile(): Promise<void> {
    await this.rowEl.getByRole('link').first().tap()
  }

  async openMenu(): Promise<Locator> {
    await this.waitVisible()
    await this.rowEl.getByRole('button', { name: t('Toolbar.more') }).click()
    return this.page.getByRole('menu')
  }

  async openContextMenu(): Promise<Locator> {
    await this.cell.click({ button: 'right' })
    const menu = this.page.getByRole('menu')
    await menu.waitFor({ state: 'visible' })
    return menu
  }

  /** Right-clicks the row and sends it to the Bin from that menu. Returns
   * the entries the menu offered. */
  async sendToTrashFromContextMenu(): Promise<string[]> {
    let items: string[] = []
    await this.sendToTrash(async () => {
      const menu = await this.openContextMenu()
      items = (await menu.getByRole('menuitem').allInnerTexts()).map(item =>
        item.trim()
      )
      return menu
    })
    return items
  }

  private async runAction(
    menuItem: RegExp,
    confirm?: ConfirmDialog,
    open: () => Promise<Locator> = () => this.openMenu()
  ): Promise<void> {
    const menu = await open()
    await menu.getByRole('menuitem', { name: menuItem }).click()
    if (!confirm) return

    const dialog = this.page.getByRole('dialog')
    if (confirm.wait === 'required') {
      await dialog.waitFor({ state: 'visible' })
    } else {
      // Brief grace period for the dialog to appear; if it doesn't, the
      // action skipped the confirm and we're already done. Only swallow
      // the timeout — anything else (page detached, closed context,
      // strict-mode violation) should propagate.
      const appeared = await dialog
        .waitFor({ state: 'visible', timeout: OPTIONAL_DIALOG_TIMEOUT })
        .then(() => true)
        .catch((err: Error) => {
          if (err.name === 'TimeoutError') return false
          throw err
        })
      if (!appeared) return
    }
    if (confirm.title) await expect(dialog).toContainText(confirm.title)
    await dialog.getByRole('button', { name: confirm.button }).click()
    await dialog.waitFor({ state: 'hidden' })
  }

  async startRename(): Promise<Locator> {
    const menu = await this.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('SelectionBar.rename'))}$`, 'i')
      })
      .click()
    const input = this.page.getByTestId('name-input').locator('input')
    await input.waitFor({ state: 'visible' })
    return input
  }

  async rename(newName: string): Promise<void> {
    const input = await this.startRename()
    await input.fill(newName)
    await input.press('Enter')
    await this.fileList
      .getByTitle(newName, { exact: true })
      .or(
        this.fileList
          .getByTestId('fil-file-filename-and-ext')
          .filter({ hasText: new RegExp(`^${escapeRegExp(newName)}$`) })
      )
      .waitFor({ state: 'visible' })
  }

  async openMoveTo(): Promise<MoveToPage> {
    const menu = await this.openMenu()
    const menuItem = menu.getByRole('menuitem', {
      name: t('SelectionBar.moveto')
    })
    if (await menuItem.isVisible()) {
      await menuItem.click()
    } else {
      // On a phone the action sheet lists buttons, labelled for mobile
      await this.page
        .getByRole('button', {
          name: new RegExp(
            `^${escapeRegExp(t('SelectionBar.moveto_mobile'))}$`,
            'i'
          )
        })
        .click()
    }
    const moveTo = new MoveToPage(this.page)
    await moveTo.waitForOpen()
    return moveTo
  }

  async openHistory(): Promise<HistoryModalPage> {
    const menu = await this.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(escapeRegExp(t('SelectionBar.history')))
      })
      .click()
    const history = new HistoryModalPage(this.page)
    await history.waitForOpen()
    return history
  }

  async moveTo(targetFolder: string): Promise<void> {
    const moveTo = await this.openMoveTo()
    await moveTo.openFolder(targetFolder)
    await moveTo.confirm()
  }

  async duplicate(): Promise<void> {
    await this.runAction(
      new RegExp(escapeRegExp(t('actions.duplicateTo.label')), 'i'),
      {
        button: new RegExp(escapeRegExp(t('DuplicateModal.confirmLabel')), 'i'),
        wait: 'required'
      }
    )
  }

  /** The confirmation names the file, so it acts on this row alone. */
  async sendToTrash(open?: () => Promise<Locator>): Promise<void> {
    await this.confirmTrash(open)
    await this.waitHidden()
  }

  /** Confirms the trash without waiting for the row to leave the list. */
  async confirmTrash(open?: () => Promise<Locator>): Promise<void> {
    await this.runAction(
      new RegExp(`^${escapeRegExp(t('SelectionBar.trash'))}$`, 'i'),
      {
        button: new RegExp(`^${escapeRegExp(t('DeleteConfirm.delete'))}$`, 'i'),
        wait: 'required',
        title: t('DeleteConfirm.title', {
          filename: this.name.replace(/\.[^.]+$/, ''),
          smart_count: 1
        })
      },
      open
    )
  }

  async download(): Promise<Download> {
    const menu = await this.openMenu()
    const download = this.page.waitForEvent('download')
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('SelectionBar.download'))}$`, 'i')
      })
      .click()
    return await download
  }

  async addToFavorites(): Promise<void> {
    await this.runAction(
      new RegExp(escapeRegExp(t('favorites.label.add')), 'i')
    )
  }

  /** Open the row's action menu and click "Share", then return a ready-to-use
   *  ShareModalPage. Use this when the toolbar's Share button is unavailable
   *  (e.g. when acting on a file, which has no folder-scoped toolbar). */
  async share(): Promise<ShareModalPage> {
    const menu = await this.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('Files.share.cta'))}$`, 'i')
      })
      .click()
    const modal = new ShareModalPage(this.page)
    await modal.waitForOpen()
    return modal
  }

  async leaveSharing(): Promise<void> {
    const menu = await this.openMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(
          escapeRegExp(t('toolbar.menu_leave_shared_drive')),
          'i'
        )
      })
      .click()
  }

  async restore(): Promise<void> {
    await this.runAction(
      new RegExp(`^${escapeRegExp(t('SelectionBar.restore'))}$`, 'i')
    )
    await this.waitHidden()
  }

  /** Bin only. */
  async deletePermanently(): Promise<void> {
    await this.runAction(
      new RegExp(`^${escapeRegExp(t('SelectionBar.destroy'))}$`, 'i'),
      {
        button: new RegExp(
          `^${escapeRegExp(t('DestroyConfirm.delete'))}$`,
          'i'
        ),
        wait: 'required'
      }
    )
    await this.waitHidden()
  }
}
