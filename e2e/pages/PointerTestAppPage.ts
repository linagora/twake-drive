import type { Locator, Page } from '@playwright/test'

import { escapeRegExp } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

export class PointerTestAppPage {
  constructor(private readonly page: Page) {}

  async create(kind: 'Docs' | 'Grist'): Promise<void> {
    await this.page
      .getByRole('button', { name: t('toolbar.menu_create'), exact: true })
      .click()
    await this.page
      .getByRole('menu')
      .getByRole('menuitem', {
        name: new RegExp(`^${escapeRegExp(kind)}$`)
      })
      .click()
  }

  get document(): Locator {
    return this.page.getByRole('heading', {
      name: 'Test document',
      exact: true
    })
  }
}
