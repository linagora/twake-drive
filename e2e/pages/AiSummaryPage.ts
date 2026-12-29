import type { Page } from '@playwright/test'

import type { FileRow } from './FileRow'
import { expect } from '../helpers/fixtures'
import { t } from '../helpers/i18n'

/** The Summarise action of a file row, and the summary the viewer shows. */
export class AiSummaryPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  async summariseFromMenu(row: FileRow): Promise<void> {
    const menu = await row.openMenu()
    await menu
      .getByRole('menuitem', { name: t('actions.summariseByAI'), exact: true })
      .click()
  }

  async expectSummary(summary: string): Promise<void> {
    await expect(this.page.getByText(summary, { exact: true })).toBeVisible()
  }

  /** Answers the assistant calls of the stack in the browser. The stack has
   * no LLM, so the answer is simulated; the text of the file reaches it. */
  async stubAssistant({
    documentText,
    summary
  }: {
    documentText: string
    summary: string
  }): Promise<void> {
    await this.page.route('**/ai/v1/tools/execute', route =>
      route.fulfill({ json: { message: documentText } })
    )
    await this.page.route('**/ai/v1/chat/completions', route =>
      route.fulfill({ json: { choices: [{ message: { content: summary } }] } })
    )
  }
}
