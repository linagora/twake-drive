/* eslint-disable import/order */
// The page of OPEN io.cozy.files (the viewer): its code comes with the page,
// and the pdf.js worker downloads while the intent starts.
import '@/targets/intents/styles'

import { pdfjs } from 'react-pdf'

import * as Embeder from '@/modules/services/components/Embeder'
import { createEmbederService } from '@/modules/services/components/LazyEmbeder'
import { provideServiceComponent } from '@/modules/services/components/serviceComponents'
import { bootIntentPage } from '@/targets/intents/boot'

provideServiceComponent(
  'OPEN',
  createEmbederService(() => Promise.resolve(Embeder))
)

bootIntentPage()

// In the HTTP cache by the time pdf.js starts its worker: Embeder sets its
// URL (src/lib/pdfjsWorker.js).
const workerSrc = pdfjs.GlobalWorkerOptions.workerSrc
if (workerSrc) fetch(workerSrc).catch(() => {})
