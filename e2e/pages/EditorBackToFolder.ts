import type { Page } from '@playwright/test'

import { t } from '../helpers/i18n'

/** Leaves an editor for its folder with the editor's back button, which forces
 * the autosave first. The Create menu opens again after a document created
 * with it, see linagora/twake-drive#4328; it covers the file row until it is
 * closed, so this closes it when it shows. */
export const backToFolderFromEditor = async (page: Page): Promise<void> => {
  await page
    .getByRole('button', { name: t('button.back') })
    .first()
    .click()
  await page.waitForURL(/#\/folder\/[^/]+$/)
  await closeReopenedCreateMenu(page)
}

const closeReopenedCreateMenu = async (page: Page): Promise<void> => {
  const menu = page.getByRole('menu')
  try {
    await menu.waitFor({ state: 'visible', timeout: 2_000 })
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') return
    throw err
  }
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
}
