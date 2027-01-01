import type { Page } from '@playwright/test'

import { expect } from '../helpers/fixtures'
import { USERS } from '../helpers/config'
import { expectViewerShows } from './viewerTitle'

/** Alice's Drive opened straight at a file's address, `#/file/<id>`. */
export class FileOpenPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async openDirect(fileId: string): Promise<void> {
    await this.#page.goto(`${USERS.alice.appUrl}/#/file/${fileId}`)
  }

  /** The viewer shows the file's content and its title, on screen. */
  async expectShown(name: string, content: string): Promise<void> {
    await expectViewerShows({
      toolbar: this.#page.getByTestId('viewer-toolbar'),
      text: this.#page.getByTestId('viewer-plaintext'),
      name,
      content
    })
  }
}
