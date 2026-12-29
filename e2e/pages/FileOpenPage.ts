import type { Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { USERS } from '../helpers/config'
import { expectViewerTitle } from './viewerTitle'

/** Alice's Drive opened straight at a file's address, `#/file/<id>`. */
export class FileOpenPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async openDirect(fileId: string): Promise<void> {
    await this.#page.goto(`${USERS.alice.appUrl}/#/file/${fileId}`)
  }

  /** The viewer shows the file's content and its title. */
  async expectShown(name: string, content: string): Promise<void> {
    await expect(this.#page.getByTestId('viewer-plaintext')).toHaveText(
      content,
      { timeout: 15_000 }
    )
    await expectViewerTitle(this.#page.getByTestId('viewer-toolbar'), name)
  }
}
