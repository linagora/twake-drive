import type { Locator } from '@playwright/test'

import { expect } from '../helpers/fixtures'

/** Checks a file is on screen in cozy-viewer: its title in the toolbar and
 * its text, both visible. The title is checked first, while the toolbar is
 * still shown: it hides itself after a while. cozy-viewer also splits a long
 * title with invisible U+200E marks, so they are removed before comparing.
 * Shared by the page and the intent frame. */
export const expectViewerShows = async ({
  toolbar,
  text,
  name,
  content
}: {
  toolbar: Locator
  text: Locator
  name: string
  content: string
}): Promise<void> => {
  await expect(toolbar).toBeVisible({ timeout: 25_000 })
  await expect
    .poll(async () =>
      ((await toolbar.textContent()) ?? '').replace(/\u200e/g, '')
    )
    .toContain(name)
  await expect(text).toBeVisible()
  await expect(text).toHaveText(content)
}
