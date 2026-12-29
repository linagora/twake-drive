import type { Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** The banner of a Nextcloud migration that is running, and its end alert. */
export class MigrationBannerPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  // toHaveText alone also passes on a hidden element, so visibility is checked too
  async expectPercent(percent: number): Promise<void> {
    const percentLine = this.page.getByTestId(
      'migration-progress-banner-percent'
    )
    await expect(percentLine).toBeVisible()
    await expect(percentLine).toHaveText(
      t('MigrationProgressBanner.percent', { percent })
    )
  }

  async expectImporting(count: number): Promise<void> {
    const importing = this.page.getByTestId(
      'migration-progress-banner-importing'
    )
    await expect(importing).toBeVisible()
    await expect(importing).toHaveText(
      t('MigrationProgressBanner.importing', { count })
    )
  }

  async expectGone(): Promise<void> {
    await expect(
      this.page.getByTestId('migration-progress-banner-percent')
    ).toHaveCount(0)
  }

  async expectCompletedAlert(): Promise<void> {
    await expect(
      this.page.getByText(t('MigrationProgressBanner.done.title'), {
        exact: true
      })
    ).toBeVisible()
  }
}
