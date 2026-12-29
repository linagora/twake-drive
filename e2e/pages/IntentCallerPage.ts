import type { Page } from '@playwright/test'

import { USERS } from '../helpers/config'
import { expectViewerShows } from './viewerTitle'

export interface LookupReference {
  type: 'io.cozy.mails.attachments'
  id: string
}

/** The LOOKUP answer: the file id of each reference, without its name. */
export interface LookupResult {
  files: Record<string, { fileId: string } | null>
}

interface CreatedIntent {
  id: string
  href: string
}

interface Ending {
  outcome: string
  data: { document?: unknown; error?: unknown }
}

const INTENT_FRAME = '[data-testid="intent-service"]'

/** Outcomes that end the caller's wait, per action. A LOOKUP is answered by
 * done alone, so its readyToUse is not an ending. */
const ENDINGS = {
  OPEN: ['readyToUse', 'done', 'error', 'cancel'],
  LOOKUP: ['done', 'error', 'cancel']
}

/** Runs in the page: creates the intent over HTTP and finds the drive
 * service's href. Self-contained, as page.evaluate serializes it. */
const createIntentInPage = async ({
  action,
  instance
}: {
  action: string
  instance: string
}): Promise<CreatedIntent> => {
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
        attributes: { action, type: 'io.cozy.files' }
      }
    })
  })
  if (!response.ok)
    throw new Error(
      `Intent creation failed: ${response.status}: ${await response.text()}`
    )
  const { data } = await response.json()
  const service = data.attributes.services.find(
    (entry: { slug: string }) => entry.slug === 'drive'
  )
  if (!service) throw new Error(`No ${action} service registered`)
  return { id: data.id, href: service.href }
}

/** Runs in the page: mounts the service's frame, posts the intent data once
 * the frame is ready and resolves with the first message whose outcome is in
 * waitFor. Self-contained, as page.evaluate serializes it. */
const runIntentInPage = ({
  created,
  hidden,
  data,
  waitFor
}: {
  created: CreatedIntent
  hidden: boolean
  data: Record<string, unknown>
  waitFor: string[]
}): Promise<Ending> => {
  const frame = document.createElement('iframe')
  frame.dataset.testid = 'intent-service'
  frame.src = created.href
  frame.hidden = hidden
  frame.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9999'
  const origin = new URL(created.href).origin
  const prefix = `intent-${created.id}:`
  return new Promise(resolve => {
    const handleMessage = (event: MessageEvent): void => {
      if (event.origin !== origin || event.source !== frame.contentWindow)
        return
      const type: string = event.data?.type ?? ''
      if (!type.startsWith(prefix)) return
      const outcome = type.slice(prefix.length)
      if (outcome === 'ready') {
        frame.contentWindow!.postMessage(data, origin)
        return
      }
      if (!waitFor.includes(outcome)) return
      window.removeEventListener('message', handleMessage)
      resolve({ outcome, data: event.data })
    }
    window.addEventListener('message', handleMessage)
    document.body.append(frame)
  })
}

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
    const created = await this.#page.evaluate(createIntentInPage, {
      action: intent.action,
      instance: USERS.alice.instance
    })
    const ending = await this.#page.evaluate(runIntentInPage, {
      created,
      hidden: intent.hidden,
      data: intent.data,
      waitFor: ENDINGS[intent.action]
    })
    if (ending.outcome === 'readyToUse') return undefined
    if (ending.outcome === 'done') {
      // An OPEN that ends before readyToUse has failed: cozy-interapp then
      // closes its frame, so the caller must not treat it as ready.
      if (intent.action === 'OPEN')
        throw new Error('OPEN ended before readyToUse')
      return ending.data.document
    }
    throw new Error(
      `${intent.action} ${ending.outcome}: ${JSON.stringify(ending.data.error ?? null)}`
    )
  }
}
