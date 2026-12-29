import type { Page } from "@playwright/test";

import { USERS } from "../helpers/config";
import { expect, escapeRegExp } from "../helpers/fixtures";

/** Alice's Drive opened straight at a file's address, `#/file/<id>`. */
export class FileOpenPage {
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async openDirect(fileId: string): Promise<void> {
    await this.#page.goto(`${USERS.alice.appUrl}/#/file/${fileId}`);
  }

  /** Checks the viewer shows `name`, and not `other`. */
  async expectShown(name: string, other: string): Promise<void> {
    await expect(
      this.#page.getByRole("heading", { name: new RegExp(escapeRegExp(name)) }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      this.#page.getByRole("heading", {
        name: new RegExp(escapeRegExp(other)),
      }),
    ).toHaveCount(0);
  }
}
