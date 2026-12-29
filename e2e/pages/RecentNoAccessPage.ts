import type { Page } from "@playwright/test";

import { expect, escapeRegExp } from "../helpers/fixtures";
import { t } from "../helpers/i18n";

/** The page Recents opens for a file the user can no longer read. */
export class RecentNoAccessPage {
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async expectShown(): Promise<void> {
    await this.#page.waitForURL(/\/recent\/no-access\/file/, {
      timeout: 25_000,
    });
    await expect(
      this.#page.getByText(
        new RegExp(escapeRegExp(t("RecentNoAccess.file_title"))),
      ),
    ).toBeVisible();
  }
}
