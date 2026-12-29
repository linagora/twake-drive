import type { Page } from '@playwright/test'

import type { FileRow } from './FileRow'
import { t } from '../helpers/i18n'

const LINK_TIMEOUT_MS = 10_000

/** The Sign action of a file row. Drive hands the document to the desktop
 * app through an eudss:// link, which the browser cannot open here: the
 * navigation the page asks for is read from the DevTools protocol. */
export class DssSignPage {
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  async signFromMenu(row: FileRow): Promise<string> {
    const session = await this.page.context().newCDPSession(this.page)
    await session.send('Page.enable')
    const link = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Drive did not open an eudss link')),
        LINK_TIMEOUT_MS
      )
      session.on('Page.frameRequestedNavigation', event => {
        if (!event.url.startsWith('eudss://')) return
        clearTimeout(timer)
        resolve(event.url)
      })
    })

    const menu = await row.openMenu()
    await menu
      .getByRole('menuitem', { name: t('actions.signWithEuDss'), exact: true })
      .click()
    const opened = await link
    await session.detach()
    return opened
  }
}
