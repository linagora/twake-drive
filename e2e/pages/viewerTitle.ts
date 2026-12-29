import type { Locator } from '@playwright/test'

import { expect } from '../helpers/fixtures'

/** cozy-viewer splits a long title with invisible U+200E marks, so the title
 * on screen is compared once those marks are gone. Shared by the page and
 * the intent frame. */
export const expectViewerTitle = async (
  toolbar: Locator,
  name: string
): Promise<void> => {
  await expect
    .poll(async () =>
      ((await toolbar.textContent()) ?? '').replace(/\u200e/g, '')
    )
    .toContain(name)
}
