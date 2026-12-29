import type { Locator, Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** The storage banner shown above 80 percent of the disk quota. */
export class QuotaBannerPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  private get text(): Locator {
    return this.page.getByText(t('PushBanner.quota.text'))
  }

  private get dismissButton(): Locator {
    return this.page.getByRole('button', {
      name: t('PushBanner.quota.actions.first')
    })
  }

  async expectShown(): Promise<void> {
    await expect(this.text).toBeVisible()
  }

  async dismiss(): Promise<void> {
    await this.dismissButton.click()
  }

  async expectHidden(): Promise<void> {
    await expect(this.text).toHaveCount(0)
  }
}
