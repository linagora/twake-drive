import type { Download, Page, Locator } from '@playwright/test'

import { FileRow } from './FileRow'
import { MoveToPage } from './MoveToPage'
import { ShareModalPage } from './ShareModalPage'
import { FileListRequests } from '../helpers/fileListRequests'
import { escapeRegExp, expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/**
 * Page object for the Drive file list view (My Drive, Trash, Favorites,
 * inside a folder or shared drive — anything that renders the standard
 * fil-content-body table). Per-row actions live on `FileRow` so callers
 * write `drive.row('foo').rename('bar')` instead of passing names through
 * many separate methods.
 */
export class DrivePage {
  private readonly page: Page
  private readonly fileRequests: FileListRequests

  constructor(page: Page) {
    this.page = page
    this.fileRequests = new FileListRequests(page)
  }

  /** Legacy empty views nest the message inside the table; prefer that ancestor. */
  get fileList(): Locator {
    return this.page
      .getByRole('table', { includeHidden: true })
      .or(this.page.getByTestId('empty-folder'))
      .first()
  }

  row(name: string): FileRow {
    return new FileRow({
      page: this.page,
      fileList: this.fileList,
      name,
      fileRequests: this.fileRequests
    })
  }

  get createButton(): Locator {
    return this.page.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(t('toolbar.menu_create'))}$`, 'i')
    })
  }

  get uploadButton(): Locator {
    return this.page.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(t('upload.label'))}$`, 'i')
    })
  }

  get openFolderError(): Locator {
    return this.page.getByText(t('error.open_folder'))
  }

  get trashSuccessAlert(): Locator {
    return this.page
      .getByRole('alert')
      .filter({ hasText: t('alert.trash_file_success') })
  }

  get emptyState(): Locator {
    return this.page.getByText(t('empty.text'))
  }

  async waitForEmptyState(): Promise<void> {
    await this.emptyState.waitFor({ state: 'visible', timeout: 10_000 })
  }

  async filterByFolders(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('filters.type.label'), exact: true })
      .click()
    await this.page
      .getByRole('option', { name: t('filters.type.options.folder') })
      .click()
  }

  get selectedFoldersFilter(): Locator {
    return this.page.getByRole('button', {
      name: t('filters.type.options.folder'),
      exact: true
    })
  }

  get sharingsFilters(): Locator {
    return this.page.getByTestId('sharings-filters')
  }

  get breadcrumb(): Locator {
    return this.page.locator('main').getByRole('navigation').first()
  }

  /** The tail of a long name is truncated, so `prefix` may be partial. */
  async openBreadcrumbItem(prefix: string): Promise<void> {
    await this.breadcrumb.getByText(prefix, { exact: false }).first().click()
  }

  /** Leaves a mark on the document that a full page load would wipe. */
  async markDocument(marker: string): Promise<void> {
    await this.page.locator('html').evaluate((root, value) => {
      root.dataset.e2eDocumentMarker = value
    }, marker)
  }

  markedDocument(marker: string): Locator {
    return this.page.locator(
      `html[data-e2e-document-marker="${marker.replace(/["\\]/g, '\\$&')}"]`
    )
  }

  /** On desktop, a row of the virtualized table. */
  virtualRow(name: string): Locator {
    return this.page
      .getByTestId('virtuoso-scroller')
      .locator('tr')
      .filter({ has: this.page.getByTitle(name, { exact: true }) })
  }

  /** On desktop, drags the row of `name` onto the
   * folder row `target`. react-dnd needs the intermediate moves of a real
   * pointer drag. Both rows must fit in the list without scrolling. */
  async dragRowOnto(name: string, target: string): Promise<void> {
    await this.virtualRow(name).hover()
    await expect(this.virtualRow(target)).toBeInViewport({ ratio: 1 })
    await this.page.mouse.down()
    const box = await this.virtualRow(target).boundingBox()
    if (!box) throw new Error(`${target} is not visible`)
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 10
    })
    await this.page.mouse.up()
  }

  /** On desktop, scrolls the list down until the row
   * of `name` is mounted. */
  async scrollVirtualizedListTo(name: string): Promise<void> {
    const scroller = this.page.getByTestId('virtuoso-scroller')
    const row = this.virtualRow(name)
    await expect
      .poll(
        async (): Promise<number> => {
          const count = await row.count()
          if (count === 0) {
            await scroller.evaluate((element: HTMLElement) => {
              element.scrollTop += element.clientHeight
            })
          }
          return count
        },
        { intervals: [100], timeout: 30_000 }
      )
      .toBeGreaterThan(0)
  }

  async selectRows(names: string[]): Promise<void> {
    if (names.length === 0) throw new Error('At least one row is required')
    for (const name of names) {
      await this.row(name).select()
    }
  }

  get toolbarMenu(): Locator {
    return this.page.getByRole('menu')
  }

  async downloadCurrentFolder(): Promise<Download> {
    const menu = await this.openToolbarMenu()
    const download = this.page.waitForEvent('download')
    await menu
      .getByRole('menuitem', {
        name: new RegExp(
          `^${escapeRegExp(t('toolbar.menu_download_folder'))}$`,
          'i'
        )
      })
      .click()
    return await download
  }

  async addCurrentFolderToFavorites(): Promise<void> {
    const menu = await this.openToolbarMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(
          `^${escapeRegExp(t('favorites.label.add'))}$`,
          'i'
        )
      })
      .click()
  }

  /** Sends the folder on display to the Bin from the menu of the toolbar. */
  async trashCurrentFolder(): Promise<void> {
    const menu = await this.openToolbarMenu()
    await menu
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(t('toolbar.trash'))}$`, 'i')
      })
      .click()
    await this.confirmTrash()
  }

  async downloadSelection(): Promise<Download> {
    const download = this.page.waitForEvent('download')
    await this.page
      .getByRole('button', {
        name: new RegExp(`^${escapeRegExp(t('SelectionBar.download'))}$`, 'i')
      })
      .click()
    return await download
  }

  async trashSelectionWithDeleteKey(): Promise<void> {
    await this.page.keyboard.press('Delete')
    await this.confirmTrash()
  }

  private async openToolbarMenu(): Promise<Locator> {
    await this.page
      .getByTestId('fil-toolbar-files')
      .getByRole('button', { name: t('Toolbar.more') })
      .click()
    return this.toolbarMenu
  }

  private async confirmTrash(): Promise<void> {
    const dialog = this.page.getByRole('dialog')
    await dialog
      .getByRole('button', {
        name: new RegExp(`^${escapeRegExp(t('DeleteConfirm.delete'))}$`, 'i')
      })
      .click()
    await dialog.waitFor({ state: 'hidden' })
  }

  // Click the recipients avatars in the folder toolbar
  // to open the ShareModal for the folder itself
  async openShareFromToolbarRecipients(): Promise<ShareModalPage> {
    await this.page
      .getByTestId('fil-toolbar-files')
      .getByTestId(/^AvatarList-avatar/)
      .first()
      .click()
    const modal = new ShareModalPage(this.page)
    await modal.waitForOpen()
    return modal
  }

  async openMoveToForSelection(): Promise<MoveToPage> {
    await this.page
      .getByRole('button', {
        name: t('SelectionBar.moveto')
      })
      .click()
    const moveTo = new MoveToPage(this.page)
    await moveTo.waitForOpen()
    return moveTo
  }

  async openShareModal(): Promise<ShareModalPage> {
    await this.page
      .getByRole('button', {
        name: t('cozy-sharing:Files.share.cta')
      })
      .click()
    const shareModal = new ShareModalPage(this.page)
    await shareModal.waitForOpen()
    return shareModal
  }

  /** Open a folder and wait until its document has loaded. The route
   * changes before `displayedFolder` is ready, while Create and Upload derive
   * their destination from that document. The attached breadcrumb item
   * confirms that the folder query has completed; the current item can be
   * clipped by the breadcrumb's ellipsis and therefore not be visible. */
  async openFolder(name: string): Promise<void> {
    await this.row(name).open()
    await this.page.waitForURL(/\/folder\/[^/]+$/)
    const desktopBreadcrumb = this.page
      .getByRole('main')
      .getByRole('navigation')
      .getByText(name, { exact: true })
    const mobileHeading = this.page
      .getByRole('banner')
      .getByRole('heading', { name, exact: true })
    await desktopBreadcrumb.or(mobileHeading).waitFor({ state: 'attached' })
  }

  async openFolderOnMobile(name: string): Promise<void> {
    await this.row(name).openOnMobile()
    await this.page.waitForURL(/\/folder\/[^/]+$/)
    await this.page
      .getByRole('banner')
      .getByRole('heading', { name, exact: true })
      .waitFor({ state: 'attached' })
  }

  async cutSelection(): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+x')
    await expect(
      this.page.getByRole('alert').filter({ hasText: t('alert.item_cut') })
    ).toBeVisible()
  }

  async paste(): Promise<void> {
    await this.startPaste()
    await this.expectPasted()
  }

  /** Paste without waiting for the result, for a paste that asks for a
   * confirmation first. */
  async startPaste(): Promise<void> {
    await this.page.keyboard.press('ControlOrMeta+v')
  }

  async expectPasted(): Promise<void> {
    await expect(
      this.page.getByRole('alert').filter({ hasText: t('alert.item_pasted') })
    ).toBeVisible()
  }

  /** Locator for the file list cell whose filename contains the substring —
   *  use for "the original and its (1) copy" style multi-row assertions. */
  matching(stem: string): Locator {
    return this.fileList
      .getByTestId('fil-file-filename-and-ext')
      .filter({ hasText: stem })
      .or(this.fileList.getByTitle(stem, { exact: false }))
  }

  async createFolder(name: string): Promise<void> {
    await this.page
      .getByRole('button', { name: t('toolbar.menu_create') })
      .click()
    await this.page.getByTestId('add-folder-link').click()
    const input = this.page.getByTestId('name-input').locator('input')
    await expect
      .poll(
        async (): Promise<number> => {
          const count = await input.count()
          if (count === 0) await this.scrollFileListToTop()
          return count
        },
        { intervals: [50], timeout: 10_000 }
      )
      .toBeGreaterThan(0)
    await input.waitFor({ state: 'visible' })
    await input.fill(name)
    await input.press('Enter')
    await this.row(name).waitVisible()
  }

  /** Returns the id of the created file, which opens in OnlyOffice. */
  async createOfficeDocument(
    kind: 'text' | 'spreadsheet' | 'slide'
  ): Promise<string> {
    await this.createButton.click()
    await this.page
      .getByRole('menu')
      .getByRole('menuitem', {
        name: new RegExp(
          `^${escapeRegExp(t(`toolbar.menu_onlyOffice.${kind}`))}$`
        )
      })
      .click()
    await this.page.waitForURL(/#\/onlyoffice\/[^/?]+\?fromCreate=true/, {
      timeout: 30_000
    })
    const fileId = this.page.url().match(/onlyoffice\/([^/?]+)/)?.[1]
    if (!fileId) throw new Error(`No file id in ${this.page.url()}`)
    return fileId
  }

  /** cozy-ui's FileInput spreads extra props onto the underlying <input
   * type=file>, so the `upload-btn` testid lives on the input itself. */
  async uploadFiles(
    files: Parameters<Locator['setInputFiles']>[0]
  ): Promise<void> {
    await this.fileList.waitFor({ state: 'visible' })
    await this.page
      .locator('input[data-testid="upload-btn"]')
      .first()
      .setInputFiles(files)
  }

  /** Right-click the empty file-list area to open RightClickAddMenu (menu id
   * `AddMenu`). Both the toolbar and the context menu render the same
   * `add-folder-link` testid, so the click is scoped to the open menu. */
  async createFolderViaContextMenu(name: string): Promise<void> {
    await this.openAddContextMenu()
    await this.page
      .getByRole('menu')
      .locator('[data-testid="add-folder-link"]')
      .click()
    const input = this.page.getByTestId('name-input').locator('input')
    await input.waitFor({ state: 'visible' })
    await input.fill(name)
    await input.press('Enter')
    await this.row(name).waitVisible()
  }

  /** Same context menu as createFolderViaContextMenu, driving the upload
   * input the menu renders. setInputFiles works on the hidden input, so this
   * asserts the menu path opens and feeds the same upload pipeline. */
  async uploadFilesViaContextMenu(filePaths: string | string[]): Promise<void> {
    await this.openAddContextMenu()
    await this.page
      .getByRole('menu')
      .locator('input[data-testid="upload-btn"]')
      .setInputFiles(filePaths)
  }

  /** Chromium supplies real filesystem entries, unlike a scripted DataTransfer. */
  async dropFiles(filePaths: string[]): Promise<void> {
    await this.fileList.waitFor({ state: 'visible' })
    const scroller: Locator = this.fileList.locator(
      'xpath=ancestor::*[@data-testid="virtuoso-scroller"][1]'
    )
    const dropTarget: Locator = scroller.or(this.fileList).first()
    await dropTarget.scrollIntoViewIfNeeded()
    const bounds = await dropTarget.boundingBox()
    if (!bounds) throw new Error('File list has no drop target')
    const session = await this.page.context().newCDPSession(this.page)
    try {
      for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
        await session.send('Input.dispatchDragEvent', {
          type,
          x: bounds.x + bounds.width / 2,
          y: bounds.y + bounds.height / 2,
          data: { items: [], files: filePaths, dragOperationsMask: 1 }
        })
      }
    } finally {
      await session.detach()
    }
  }

  private async scrollFileListToTop(): Promise<void> {
    const scroller = this.page.getByTestId('virtuoso-scroller')
    if ((await scroller.count()) === 0) return
    await scroller.evaluate((element: HTMLElement) => {
      element.scrollTop = 0
    })
  }

  /** Callers must be in an empty folder so the click opens AddMenu, not a row menu. */
  private async openAddContextMenu(): Promise<void> {
    await this.fileList.click({ button: 'right' })
    await this.page.getByRole('menu').waitFor({ state: 'visible' })
  }
}
