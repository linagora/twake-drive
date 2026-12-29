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
    const menu = await row.openMenu()
    const item = menu.getByRole('menuitem', {
      name: t('actions.signWithEuDss'),
      exact: true
    })
    const session = await this.page.context().newCDPSession(this.page)
    let timer: NodeJS.Timeout | undefined
    try {
      await session.send('Page.enable')
      const link = new Promise<string>((resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('Drive did not open an eudss link')),
          LINK_TIMEOUT_MS
        )
        session.on('Page.frameRequestedNavigation', event => {
          if (!event.url.startsWith('eudss://')) return
          resolve(event.url)
        })
      })
      // Awaited together with the click, so a late or failed click rejects here
      const [opened] = await Promise.all([link, item.click()])
      return opened
    } finally {
      clearTimeout(timer)
      await session.detach()
    }
  }
}
