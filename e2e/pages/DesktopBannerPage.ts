import type { Locator, Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** The banner that offers the desktop app, with its Close button. */
export class DesktopBannerPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  private get text(): Locator {
    return this.page.getByText(
      t('Nav.banner-txt-client', { name: 'Twake Drive' })
    )
  }

  async expectShown(): Promise<void> {
    await expect(this.text).toBeVisible()
  }

  async close(): Promise<void> {
    await this.page
      .getByRole('button', { name: t('SelectionBar.close'), exact: true })
      .click()
  }

  /** The offer of the sidebar only shows once the banner's close is stored,
   * so it tells the page has read that the banner was closed. */
  async expectSidebarOffer(): Promise<void> {
    await expect(
      this.page.getByText('Twake Drive App', { exact: true })
    ).toBeVisible()
  }

  async expectHidden(): Promise<void> {
    await expect(this.text).toHaveCount(0)
  }
}
