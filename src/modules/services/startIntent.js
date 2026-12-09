import Intents from 'cozy-interapp'

import { getFilePickerConfig } from './components/FilePicker/config'
import {
  getMoveIntentConfig,
  initializeMoveIntent
} from './components/MoveIntent/initialization'
import { initializePickerNavigation } from './components/pickerNavigation'
import { loadServiceComponent } from './components/serviceComponents'

import { buildFileOrFolderByIdQuery } from '@/queries'

export function isFileNavigationIntent(intent) {
  return (
    ['PICK', 'MOVE'].includes(intent?.attributes?.action) &&
    intent?.attributes?.type === 'io.cozy.files'
  )
}

export const isOpenIntent = intent =>
  intent?.attributes?.action === 'OPEN' &&
  intent?.attributes?.type === 'io.cozy.files'

// The viewer asks for the file under the same query: it gets this request
// rather than a second one.
const prefetchOpenedFile = (client, service) => {
  try {
    const id = service.getData?.()?.id
    if (!id) return
    const query = buildFileOrFolderByIdQuery(id)
    Promise.resolve(client.query(query.definition(), query.options)).catch(
      () => {}
    )
  } catch {
    // the viewer reports the errors of its own request
  }
}

/**
 * Starts the service of an intent: the intent (from the page, where
 * cozy-stack inlines it), the code of its service and the handshake with the
 * caller, all at once, then what the service needs before it shows.
 *
 * @returns {{ intent: Promise, ready: Promise, getService: Function }} the
 * intent; then `{ component, service, intent, pickerConfig }`; the service
 * once the handshake is done, to report an error to the caller.
 */
export const startIntent = (client, intentId) => {
  const intents = new Intents({ client })
  // The intent is available before the handshake, allowing the loading surface to use its theme.
  const intentPromise = intents.request.get(intentId, { tryDOM: true })
  const servicePromise = intents.createService(intentId, window)
  let service

  const ready = (async () => {
    const pendingIntent = await intentPromise
    // the code of the service, loaded during the handshake
    const pendingComponent = loadServiceComponent(pendingIntent)
    pendingComponent.catch(() => {}) // awaited below, or replaced
    service = await servicePromise
    const intent = service.getIntent()
    if (isOpenIntent(intent)) prefetchOpenedFile(client, service)
    const sameService =
      intent?.attributes?.action === pendingIntent?.attributes?.action &&
      intent?.attributes?.type === pendingIntent?.attributes?.type
    const componentPromise = sameService
      ? pendingComponent
      : loadServiceComponent(intent)
    let pickerConfig = null
    if (isFileNavigationIntent(intent)) {
      const serviceData = service.getData?.()
      const isMove = intent.attributes.action === 'MOVE'
      pickerConfig = isMove
        ? await initializeMoveIntent(
            client,
            getMoveIntentConfig(intent, serviceData)
          )
        : await initializePickerNavigation(
            client,
            getFilePickerConfig(intent, serviceData)
          )
    }
    const component = await componentPromise
    return { component, service, intent, pickerConfig }
  })()

  return { intent: intentPromise, ready, getService: () => service }
}

let early = null

/**
 * Starts the intent of the page as soon as its script runs, before the
 * translations and the first render: IntentHandler takes it over.
 */
export const startIntentEarly = (client, intentId) => {
  const started = startIntent(client, intentId)
  // IntentHandler handles the errors, once it takes it over
  started.intent.catch(() => {})
  started.ready.catch(() => {})
  early = { client, intentId, started }
  return started
}

/** The intent started early for this client and id, once. */
export const takeEarlyIntent = (client, intentId) => {
  if (!early || early.client !== client || early.intentId !== intentId)
    return null
  const { started } = early
  early = null
  return started
}
