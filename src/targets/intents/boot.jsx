import React from 'react'
import { createRoot } from 'react-dom/client'

import { createIntentClient } from './client'

import IntentProvider from '@/lib/IntentProvider'
import { getQueryParameter } from '@/lib/react-cozy-helpers'
import { loadLocales } from '@/locales'
import { SelectionProvider } from '@/modules/selection/SelectionProvider'
import IntentHandler from '@/modules/services'
import { startIntentEarly } from '@/modules/services/startIntent'

/**
 * Renders the service of the intent of the page. The scripts come after the
 * root and the inlined intent: the intent, the code of its service and the
 * handshake start before the translations and the first render.
 *
 * @param {object} options
 * @param {import('react').ElementType} options.sharingProvider - cozy-sharing's SharingProvider, or DeferredSharingProvider for a page whose first render needs no sharing.
 */
export const bootIntentPage = ({ sharingProvider }) => {
  const { root, data, client } = createIntentClient()
  const { intent } = getQueryParameter()
  startIntentEarly(client, intent)

  const render = async () => {
    const dictRequire = await loadLocales(data.locale)
    createRoot(root).render(
      <IntentProvider
        client={client}
        lang={data.locale}
        dictRequire={dictRequire}
        sharingProvider={sharingProvider}
      >
        <SelectionProvider clearOnLocationChange={false}>
          <IntentHandler intentId={intent} />
        </SelectionProvider>
      </IntentProvider>
    )
  }
  render()
}
