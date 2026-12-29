import type { Page, Route } from '@playwright/test'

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

  /** The viewer panel of the assistant, found by its fixed title and body
   * label, so the answer cannot pick the container it is checked in. */
  async expectSummary(summary: string): Promise<void> {
    const panel = this.page
      .locator('div')
      .filter({
        has: this.page.getByText(t('cozy-viewer:Viewer.ai.panelTitle'), {
          exact: true
        })
      })
      .filter({
        has: this.page.getByText(t('cozy-viewer:Viewer.ai.bodyText'), {
          exact: true
        })
      })
      .last()
    await expect(panel.getByText(summary, { exact: true })).toBeVisible()
  }

  /** Answers the assistant calls of the stack in the browser. The stack has
   * no LLM, so the answer is simulated. Each call must carry the text of the
   * document, or it fails, so a summary of another text cannot pass. */
  async stubAssistant({
    documentText,
    summary
  }: {
    documentText: string
    summary: string
  }): Promise<void> {
    const carriesDocument = (route: Route): boolean =>
      (route.request().postDataBuffer()?.toString('utf8') ?? '').includes(
        documentText
      )
    await this.page.route('**/ai/v1/tools/execute', route =>
      carriesDocument(route)
        ? route.fulfill({ json: { message: documentText } })
        : route.fulfill({ status: 400, body: 'no document text' })
    )
    await this.page.route('**/ai/v1/chat/completions', route =>
      carriesDocument(route)
        ? route.fulfill({
            json: { choices: [{ message: { content: summary } }] }
          })
        : route.fulfill({ status: 400, body: 'no document text' })
    )
  }
}
