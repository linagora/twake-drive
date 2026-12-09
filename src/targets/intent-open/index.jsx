/* eslint-disable import/order */
// The page of OPEN io.cozy.files (the viewer). The viewer stays a chunk of its
// own, asked for as soon as the script runs: on a slow network the page runs,
// and its handshake and the request for the file go, while it downloads,
// instead of waiting for it. The pdf.js worker follows it.
import '@/targets/intents/styles'

import SharingProvider from 'cozy-sharing'

import { createEmbederService } from '@/modules/services/components/LazyEmbeder'
import { provideServiceComponent } from '@/modules/services/components/serviceComponents'
import { bootIntentPage } from '@/targets/intents/boot'

const embeder = import(
  /* webpackChunkName: "intent-viewer" */ '@/modules/services/components/Embeder'
)
// LazyEmbeder reports a failure, and loads it again on a retry
embeder.catch(() => {})
let first = true
const loadEmbeder = () => {
  if (!first)
    return import(
      /* webpackChunkName: "intent-viewer" */ '@/modules/services/components/Embeder'
    )
  first = false
  return embeder
}

provideServiceComponent('OPEN', createEmbederService(loadEmbeder))

bootIntentPage({ sharingProvider: SharingProvider })

// In the HTTP cache by the time pdf.js starts its worker: Embeder sets its
// URL (src/lib/pdfjsWorker.js).
embeder
  .then(async () => {
    const { pdfjs } = await import('react-pdf')
    const workerSrc = pdfjs.GlobalWorkerOptions.workerSrc
    if (workerSrc) await fetch(workerSrc)
    return undefined
  })
  .catch(() => {})
