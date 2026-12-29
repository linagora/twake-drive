import type { Page } from '@playwright/test'

import { USERS } from '../helpers/config'
import { expect } from '../helpers/fixtures'
import { expectViewerShows } from './viewerTitle'

export interface LookupReference {
  type: 'io.cozy.mails.attachments'
  id: string
}

/** The LOOKUP answer: the file id of each reference, without its name. */
export interface LookupResult {
  files: Record<string, { fileId: string } | null>
}

const INTENT_FRAME = '[data-testid="intent-service"]'

/** A caller page on Alice's instance that starts intents the way another app
 * does: it creates the intent over HTTP, opens the service in a frame and
 * posts the data once the service is ready. */
export class IntentCallerPage {
  readonly #page: Page

  constructor(page: Page) {
    this.#page = page
  }

  async open(): Promise<void> {
    await this.#page.goto(USERS.alice.appUrl)
    await this.#page.locator('[data-cozy]').waitFor({ state: 'attached' })
  }

  /** Starts an OPEN intent in a full-window frame, as a desktop caller does,
   * and resolves once the service is ready to use, as the caller's own
   * loading state waits for it. */
  async openFile(fileId: string): Promise<void> {
    await this.#run({
      action: 'OPEN',
      data: { id: fileId },
      hidden: false
    })
  }

  /** Checks the OPEN frame shows the file's content and title, on screen. */
  async expectFileShown(name: string, content: string): Promise<void> {
    const frame = this.#page.frameLocator(INTENT_FRAME)
    await expectViewerShows({
      toolbar: frame.getByTestId('viewer-toolbar'),
      text: frame.getByTestId('viewer-plaintext'),
      name,
      content
    })
  }

  /** Starts a LOOKUP intent in a hidden frame and resolves with the answer
   * the service sends back under its `document` key. */
  async lookup(references: LookupReference[]): Promise<LookupResult> {
    return (await this.#run({
      action: 'LOOKUP',
      data: { references },
      hidden: true
    })) as LookupResult
  }

  async #run(intent: {
    action: 'OPEN' | 'LOOKUP'
    data: Record<string, unknown>
    hidden: boolean
  }): Promise<unknown> {
    return this.#page.evaluate(
      async ({ intent, instance }) => {
        const cozy = JSON.parse(
          document.querySelector('[data-cozy]')!.getAttribute('data-cozy')!
        )
        const response = await fetch(`http://${instance}/intents`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${cozy.token}`,
            'Content-Type': 'application/vnd.api+json'
          },
          body: JSON.stringify({
            data: {
              type: 'io.cozy.intents',
              attributes: {
                action: intent.action,
                type: 'io.cozy.files'
              }
            }
          })
        })
        if (!response.ok)
          throw new Error(
            `Intent creation failed: ${response.status}: ${await response.text()}`
          )
        const { data: created } = await response.json()
        const service = created.attributes.services.find(
          (entry: { slug: string }) => entry.slug === 'drive'
        )
        if (!service) throw new Error(`No ${intent.action} service registered`)

        const frame = document.createElement('iframe')
        frame.dataset.testid = 'intent-service'
        frame.src = service.href
        frame.hidden = intent.hidden
        frame.style.cssText =
          'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9999'
        const origin = new URL(service.href).origin
        const prefix = `intent-${created.id}:`
        const result = new Promise((resolve, reject) => {
          const handleMessage = (event: MessageEvent): void => {
            if (event.origin !== origin || event.source !== frame.contentWindow)
              return
            const type: string = event.data?.type ?? ''
            if (!type.startsWith(prefix)) return
            const outcome = type.slice(prefix.length)
            if (outcome === 'ready') {
              frame.contentWindow!.postMessage(intent.data, origin)
              return
            }
            if (outcome === 'readyToUse' && intent.action === 'OPEN') {
              window.removeEventListener('message', handleMessage)
              resolve(undefined)
              return
            }
            // Only LOOKUP answers with done. An OPEN that ends before it is
            // ready has failed: cozy-interapp then closes its frame.
            if (outcome === 'done') {
              window.removeEventListener('message', handleMessage)
              if (intent.action === 'OPEN') {
                reject(new Error('OPEN ended before readyToUse'))
              } else {
                resolve(event.data.document)
              }
              return
            }
            if (outcome === 'error' || outcome === 'cancel') {
              window.removeEventListener('message', handleMessage)
              reject(
                new Error(
                  `${intent.action} ${outcome}: ${JSON.stringify(event.data.error ?? null)}`
                )
              )
            }
          }
          window.addEventListener('message', handleMessage)
        })
        document.body.append(frame)
        return result
      },
      { intent, instance: USERS.alice.instance }
    )
  }
}
