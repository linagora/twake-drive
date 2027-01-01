import type { Page } from '@playwright/test'

import { USERS } from '../helpers/config'
import { expect, escapeRegExp } from '../helpers/fixtures'
import { t } from '../helpers/i18n'
import type { DrivePage } from './DrivePage'

/** Bob's Recents, and the page it opens for a file he can no longer read. */
export class RecentNoAccessPage {
  readonly #page: Page
  readonly #drive: DrivePage

  constructor(page: Page, drive: DrivePage) {
    this.#page = page
    this.#drive = drive
  }

  /** Opens Bob's Drive, then its Recents: the page must hold the Recents
   * sidebar, which a fresh test page does not. */
  async goToRecents(): Promise<void> {
    await this.#page.goto(USERS.bob.appUrl)
    await this.#page.getByRole('link', { name: t('Nav.item_recent') }).click()
    await this.#page.waitForURL(/\/recent/)
  }

  /** Double-clicks the name cell itself: the row's menu button is absent on
   * an unreadable recent, so FileRow.open cannot reach the link from it. */
  async openUnreadable(name: string): Promise<void> {
    await this.#drive.row(name).waitVisible()
    await this.#drive.row(name).cell.dblclick()
  }

  async expectShown(): Promise<void> {
    await this.#page.waitForURL(/\/recent\/no-access\/file/, {
      timeout: 25_000
    })
    await expect(
      this.#page.getByText(
        new RegExp(escapeRegExp(t('RecentNoAccess.file_title')))
      )
    ).toBeVisible()
  }
}
