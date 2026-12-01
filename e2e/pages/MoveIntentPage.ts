import type { FrameLocator, Locator, Page } from '@playwright/test'

import { USERS, type User } from '../helpers/config'
import { escapeRegExp, expect, expectRowDisabled } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import { createMoveIntent } from '../helpers/intents'
import { FilePickerPage } from './FilePickerPage'
import { expectFolderBeforeFile } from './pickerOrdering'

export interface MoveIntentMessage {
  type: string
  error?: { name: string; message: string }
  document?: unknown
}

export interface MovedIntentFile {
  _id: string
  _type: string
  _rev: string
  name: string
  mime: string
  size: string | number
  dir_id: string
  path: string
  driveId?: string
}

const MOVE_INTENT_FRAME = 'iframe[src*="intents"]'

function isMoveResultMessage(message: MoveIntentMessage): boolean {
  return [':done', ':exposeFrameRemoval'].some(suffix =>
    message.type.endsWith(suffix)
  )
}

export class MoveIntentPage {
  private readonly moveCounts = new Map<string, number>()
  private readonly readCounts = new Map<string, number>()
  private sharedMoveCount = 0
  private readonly sharedPageFolders = new Set<string>()
  constructor(
    private readonly page: Page,
    private readonly user: User = USERS.alice
  ) {
    page.on('request', request => {
      const url = new URL(request.url())
      const path = url.pathname
      const sharedPage = path.match(/^\/sharings\/drives\/[^/]+\/([^/]+)$/)
      if (
        request.method() === 'GET' &&
        sharedPage &&
        url.searchParams.has('page[cursor]')
      ) {
        this.sharedPageFolders.add(sharedPage[1])
      }
      const id = path.match(/\/files\/([^/]+)\/?$/)?.[1]
      if (id && request.method() === 'PATCH')
        this.moveCounts.set(id, (this.moveCounts.get(id) ?? 0) + 1)
      if (id && request.method() === 'GET')
        this.readCounts.set(id, (this.readCounts.get(id) ?? 0) + 1)
      if (path.endsWith('/sharings/drives/move') && request.method() === 'POST')
        this.sharedMoveCount++
    })
  }

  async open(data: Record<string, unknown>): Promise<string> {
    await this.page.goto(`${this.user.appUrl}/#/folder`)
    const intent = await createMoveIntent(this.user)
    await this.page.evaluate(
      ({ intent, data }) => {
        document.getElementById('move-intent-messages')?.remove()
        const output = document.createElement('output')
        output.id = 'move-intent-messages'
        output.textContent = '[]'
        const frame = document.createElement('iframe')
        frame.dataset.testid = 'move-intent-frame'
        frame.src = intent.href
        frame.style.cssText =
          'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9999'
        output.hidden = true
        const origin = new URL(intent.href).origin
        const listener = (event: MessageEvent<MoveIntentMessage>): void => {
          if (event.source !== frame.contentWindow || event.origin !== origin)
            return
          const message = event.data
          if (!message.type?.startsWith(`intent-${intent.id}:`)) return
          const messages = JSON.parse(
            output.textContent || '[]'
          ) as MoveIntentMessage[]
          messages.push(message)
          output.textContent = JSON.stringify(messages)
          if (message.type.endsWith(':ready')) {
            frame.contentWindow?.postMessage(data, origin)
          }
          if (
            ['cancel', 'error', 'done'].some(type =>
              message.type.endsWith(`:${type}`)
            )
          ) {
            frame.remove()
            window.removeEventListener('message', listener)
          }
        }
        window.addEventListener('message', listener)
        document.body.append(output, frame)
      },
      { intent, data }
    )
    return intent.id
  }

  async messages(): Promise<MoveIntentMessage[]> {
    return JSON.parse(
      (await this.page.locator('#move-intent-messages').textContent()) || '[]'
    ) as MoveIntentMessage[]
  }

  async waitReady(): Promise<void> {
    await expect
      .poll(
        async () =>
          (await this.messages()).filter(message =>
            message.type.endsWith(':readyToUse')
          ).length
      )
      .toBe(1)
    await expect(this.frame().getByTestId('move-intent')).toBeVisible()
  }

  async expectTabs(names: string[]): Promise<void> {
    await expect(this.frame().getByRole('tab')).toHaveText(names)
  }

  row(name: string): Locator {
    const frame = this.frame()
    return frame
      .getByTestId('list-item')
      .filter({ has: frame.getByTitle(name, { exact: true }) })
  }

  async expectRowDisabled(name: string): Promise<void> {
    await expectRowDisabled(this.row(name))
  }

  /** A row, also when a reason disables it: such a row has no title. The middle
   * of a long name can be cut. */
  namedRow(name: string): Locator {
    const half = Math.ceil(name.length / 2)
    return this.frame().getByRole('row', {
      name: new RegExp(
        `^${escapeRegExp(name.slice(0, half))}.*${escapeRegExp(name.slice(half))}`
      )
    })
  }

  async expectNamedRowDisabled(name: string): Promise<void> {
    await expectRowDisabled(this.namedRow(name))
  }

  /** No row of `name` at any scroll position of the list, from its top to its
   * end: the list only mounts the rows in view. */
  async expectNoNamedRow(name: string): Promise<void> {
    const scroller = this.frame().getByTestId('virtuoso-scroller')
    // The rows of a new scroll position are mounted on a later frame
    const waitForRender = (): Promise<void> =>
      scroller.evaluate(
        () =>
          new Promise<void>(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          })
      )
    await scroller.evaluate((element: HTMLElement) => {
      element.scrollTop = 0
    })
    await waitForRender()
    for (;;) {
      await expect(this.namedRow(name)).toHaveCount(0)
      const isAtEnd = await scroller.evaluate((element: HTMLElement) => {
        const end = element.scrollHeight - element.clientHeight
        if (element.scrollTop >= end) return true
        element.scrollTop = Math.min(
          element.scrollTop + element.clientHeight,
          end
        )
        return false
      })
      if (isAtEnd) return
      await waitForRender()
    }
  }

  async expectFolderBeforeFile(folder: string, file: string): Promise<void> {
    await expectFolderBeforeFile(this.row(folder), this.row(file))
  }

  async navigateToFolder(name: string): Promise<void> {
    await new FilePickerPage(this.page, this.user).scrollToItem(name)
    await this.row(name).getByTestId('choice-onclick').click()
    await this.expectBreadcrumb(name)
  }

  async doubleClickFolder(
    name: string,
    target: 'row' | 'chevron'
  ): Promise<void> {
    const row = this.row(name)
    const control =
      target === 'chevron'
        ? row.getByRole('button', { name: t('Move.openFolder') })
        : row.getByTestId('choice-onclick')
    await control.dblclick({ delay: 150 })
    await this.expectBreadcrumb(name)
  }

  async navigateToFolderOnMobile(name: string): Promise<void> {
    await new FilePickerPage(this.page, this.user).scrollToItem(name)
    await this.row(name).getByTestId('listitem-onclick').tap()
    await this.expectBreadcrumb(name)
  }

  async selectSharings(): Promise<void> {
    await this.frame()
      .getByRole('tab', { name: t('Nav.item_sharings') })
      .click()
  }

  private breadcrumb(): Locator {
    return this.frame().getByTestId('file-picker-breadcrumb')
  }

  async expectBreadcrumb(name: string, visible = true): Promise<void> {
    const item = this.breadcrumb().getByText(name, { exact: true })
    if (visible) await expect(item).toBeVisible()
    else await expect(item).toHaveCount(0)
  }

  async expectTheme(theme: 'light' | 'dark'): Promise<void> {
    await expect(
      this.frame()
        .locator(`.TwakeTheme--${theme}`)
        .filter({ has: this.frame().getByTestId('move-intent') })
    ).toBeVisible()
  }

  async expectCanMove(): Promise<void> {
    await expect(
      this.frame().getByRole('button', { name: t('Move.action'), exact: true })
    ).toBeEnabled()
  }

  async confirmMove(): Promise<void> {
    await this.frame()
      .getByRole('button', { name: t('Move.action'), exact: true })
      .click()
  }

  async confirmInsideSharing(): Promise<void> {
    const dialog = this.frame().getByRole('dialog', {
      name: t('Move.insideSharedFolder.title')
    })
    await expect(dialog).toBeVisible()
    await dialog
      .getByRole('button', {
        name: t('Move.insideSharedFolder.confirm'),
        exact: true
      })
      .click()
  }

  async confirmOutsideSharing(name: string): Promise<void> {
    const dialog = this.frame().getByRole('dialog', {
      name: t('Move.outsideSharedFolder.title', { sharedFolder: name })
    })
    await expect(dialog).toBeVisible()
    await dialog
      .getByRole('button', {
        name: t('Move.outsideSharedFolder.confirm'),
        exact: true
      })
      .click()
  }

  async expectPartial(
    successCount: number,
    failureCount: number
  ): Promise<void> {
    await expect(
      this.frame().getByText(
        t('Move.partialError', { successCount, failureCount })
      )
    ).toBeVisible()
    for (const button of await this.breadcrumb().getByRole('button').all())
      await expect(button).toBeDisabled()
    await expect(
      this.frame().getByRole('button', {
        name: t('Move.addFolder'),
        exact: true
      })
    ).toBeDisabled()
  }

  async expectFinalizationError(): Promise<void> {
    await expect(
      this.frame().getByText(t('FilePicker.errors.DOCUMENTS_FAILED'))
    ).toBeVisible()
    await expect(
      this.frame().getByRole('button', {
        name: t('Viewer.loading.retry'),
        exact: true
      })
    ).toBeEnabled()
  }

  async retryResult(): Promise<void> {
    await this.frame()
      .getByRole('button', { name: t('Viewer.loading.retry'), exact: true })
      .click()
  }

  async createFolder(name: string): Promise<void> {
    await this.frame()
      .getByRole('button', { name: t('Move.addFolder'), exact: true })
      .click()
    await this.frame()
      .getByRole('textbox', { name: t('Move.folderName'), exact: true })
      .fill(name)
    await this.frame()
      .getByRole('textbox', { name: t('Move.folderName'), exact: true })
      .press('Enter')
    await expect(this.row(name)).toBeVisible()
  }

  moveRequestCount(fileId: string): number {
    return this.moveCounts.get(fileId) ?? 0
  }
  readRequestCount(fileId: string): number {
    return this.readCounts.get(fileId) ?? 0
  }
  crossDriveMoveRequestCount(): number {
    return this.sharedMoveCount
  }

  async expectSharedPagination(folderId: string): Promise<void> {
    await expect
      .poll(async () => {
        if (this.sharedPageFolders.has(folderId)) return true
        await this.frame()
          .getByTestId('virtuoso-scroller')
          .evaluate(element => {
            element.scrollTop = element.scrollHeight
          })
        return false
      })
      .toBe(true)
    await this.frame()
      .getByTestId('virtuoso-scroller')
      .evaluate(element => {
        element.scrollTop = 0
      })
  }

  async failNextSharedPage(folderId: string): Promise<void> {
    await this.page.route(
      url =>
        url.pathname.startsWith('/sharings/drives/') &&
        url.pathname.endsWith(`/${folderId}`) &&
        url.searchParams.has('page[cursor]'),
      route =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [{ status: '503', title: 'Unavailable' }]
          })
        }),
      { times: 1 }
    )
  }

  async expectSourceError(): Promise<void> {
    const error = this.frame().getByTestId('file-picker-source-error')
    await expect
      .poll(async () => {
        if (await error.isVisible()) return true
        await this.frame()
          .getByTestId('virtuoso-scroller')
          .evaluate(element => {
            element.scrollTop = element.scrollHeight
          })
        return false
      })
      .toBe(true)
  }

  async failNextMove(fileId: string): Promise<void> {
    await this.page.route(
      url => url.pathname === `/files/${fileId}`,
      async route => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Injected move failure' })
        })
      },
      { times: 1 }
    )
  }

  async blockNextMove(fileId: string): Promise<() => void> {
    let release: () => void = () => {}
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    await this.page.route(
      url => url.pathname === `/files/${fileId}`,
      async route => {
        await gate
        await route.continue()
      },
      { times: 1 }
    )
    return release
  }

  async failResultParentReads(
    fileId: string,
    parentId: string
  ): Promise<() => void> {
    let blocked = true
    await this.page.route(
      url => url.pathname === `/files/${parentId}`,
      async route => {
        if (
          blocked &&
          this.moveRequestCount(fileId) > 0 &&
          route.request().method() === 'GET'
        ) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Injected result parent failure' })
          })
        } else await route.continue()
      }
    )
    return () => {
      blocked = false
    }
  }

  async makeNextMoveResponseIncomplete(fileId: string): Promise<void> {
    await this.page.route(
      url => url.pathname === `/files/${fileId}`,
      async route => {
        const response = await route.fetch()
        const body = (await response.json()) as {
          data: { attributes: Record<string, unknown> }
        }
        delete body.data.attributes.mime
        await route.fulfill({ response, json: body })
      },
      { times: 1 }
    )
  }

  async waitResult(): Promise<MovedIntentFile[]> {
    await expect
      .poll(async () => (await this.messages()).some(isMoveResultMessage))
      .toBe(true)
    await expect(this.page.locator(MOVE_INTENT_FRAME)).toHaveCount(0)
    const document = (await this.messages()).find(isMoveResultMessage)?.document
    if (!Array.isArray(document))
      throw new Error('Expected an array MOVE result')
    for (const file of document) {
      expect(file).toMatchObject({
        _id: expect.any(String),
        _rev: expect.any(String),
        _type: 'io.cozy.files',
        type: 'file',
        name: expect.any(String),
        mime: expect.any(String),
        size: expect.anything(),
        dir_id: expect.any(String),
        path: expect.any(String)
      })
    }
    return document as MovedIntentFile[]
  }

  async cancel(): Promise<void> {
    await this.frame()
      .getByRole('button', { name: t('Move.cancel'), exact: true })
      .click()
    await expect(this.page.locator(MOVE_INTENT_FRAME)).toHaveCount(0)
  }

  async waitError(): Promise<MoveIntentMessage> {
    await expect
      .poll(async () =>
        (await this.messages()).some(message => message.type.endsWith(':error'))
      )
      .toBe(true)
    await expect(this.page.locator(MOVE_INTENT_FRAME)).toHaveCount(0)
    const message = (await this.messages()).find(message =>
      message.type.endsWith(':error')
    )
    if (!message) throw new Error('Expected an intent error message')
    return message
  }

  private frame(): FrameLocator {
    return this.page.frameLocator(MOVE_INTENT_FRAME)
  }
}
