// The page of UPLOAD and LOOKUP io.cozy.files: services in the background,
// without a UI, so without React, the styles nor the translations. The
// handshake starts as soon as the script runs.
import Intents from 'cozy-interapp'
import logger from 'cozy-logger'

import { getQueryParameter } from '@/lib/react-cozy-helpers'
import { runLookup } from '@/modules/services/runLookup'
import { runUpload } from '@/modules/services/runUpload'
import { createIntentClient } from '@/targets/intents/client'

const RUNNERS = { UPLOAD: runUpload, LOOKUP: runLookup }

const start = async () => {
  const { client } = createIntentClient()
  const { intent: intentId } = getQueryParameter()
  let service
  try {
    service = await new Intents({ client }).createService(intentId, window)
    const intent = service.getIntent()
    const run =
      intent?.attributes?.type === 'io.cozy.files' &&
      RUNNERS[intent.attributes.action]
    if (!run) throw new Error(`No service for ${intent?.attributes?.action}`)
    const controller = new AbortController()
    window.addEventListener('pagehide', () => controller.abort())
    await run(client, service, controller.signal)
  } catch (error) {
    logger.error(error)
    service?.throw(new Error(error?.message || String(error)))
  }
}

start()
