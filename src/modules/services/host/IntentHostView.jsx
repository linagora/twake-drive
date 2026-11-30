/* eslint-disable import/order */
import 'cozy-ui/transpiled/react/stylesheet.css'
import 'cozy-ui/dist/cozy-ui.utils.min.css'
import 'cozy-sharing/dist/stylesheet.css'

import React from 'react'
import { createRoot } from 'react-dom/client'

import { IntentError } from '@linagora/twake-sdk'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'

import IntentProvider from '@/lib/IntentProvider'
import registerClientPlugins from '@/lib/registerClientPlugins'
import { loadLocales } from '@/locales'
import { SelectionProvider } from '@/modules/selection/SelectionProvider'
import { getFilePickerConfig } from '@/modules/services/components/FilePicker/config'
import { MoveIntent } from '@/modules/services/components/MoveIntent'
import {
  getMoveIntentConfig,
  initializeMoveIntent
} from '@/modules/services/components/MoveIntent/initialization'
import Picker from '@/modules/services/components/Picker'
import { initializePickerNavigation } from '@/modules/services/components/pickerNavigation'

// ambient styles
import styles from '@/styles/main.styl' // eslint-disable-line no-unused-vars

/**
 * The V1 service of cozy-interapp, as the V1 components use it, on top of a
 * V2 request: the components of the picker and of the move run unchanged.
 */
export function makeServiceAdapter(request, { resolve, reject }) {
  const intent = {
    _id: String(request.id),
    attributes: {
      action: request.action,
      type: request.type,
      client: request.caller.origin
    }
  }
  return {
    getIntent: () => intent,
    getData: () => request.data,
    notifyReadyToUse: () => {
      // Throws `busy` while another request is on screen
      try {
        request.show()
      } catch (error) {
        reject(error)
      }
    },
    terminate: result => resolve(result),
    cancel: () => reject(new IntentError('cancelled', 'Closed by the user')),
    throw: error => reject(error),
    sendResult: data => request.progress(data),
    resizeClient: size => request.resize(size),
    // The container of a V2 client has no chrome: Drive draws its own close button
    hideCross: () => undefined,
    showCross: () => undefined
  }
}

async function prepare(client, service) {
  const intent = service.getIntent()
  const data = service.getData()
  if (intent.attributes.action === 'MOVE') {
    const config = await initializeMoveIntent(
      client,
      getMoveIntentConfig(intent, data)
    )
    return { Component: MoveIntent, config }
  }
  const config = await initializePickerNavigation(
    client,
    getFilePickerConfig(intent, data)
  )
  return { Component: Picker, config }
}

// One root for the page: its providers (sharing, realtime, dataproxy) are
// mounted once, each request gets a fresh subtree under them
let host = null
// The request on screen: one at a time, the next one is answered `busy`
let activeId = null

async function getHost(client, container, lang) {
  if (!host) {
    host = (async () => {
      registerClientPlugins(client)
      const dictRequire = await loadLocales(lang)
      const root = createRoot(container)
      const render = children =>
        root.render(
          <IntentProvider client={client} lang={lang} dictRequire={dictRequire}>
            {children}
          </IntentProvider>
        )
      return { render }
    })()
  }
  return host
}

/**
 * Shows PICK or MOVE for one request: resolves with its result, rejects when
 * it is cancelled or fails. The subtree is unmounted once the request is
 * answered, so the next request starts clean (root folder, no selection).
 */
export async function showIntentView({ client, container, lang, request }) {
  if (activeId !== null) {
    throw new IntentError('busy', 'Another intent is on screen')
  }
  activeId = request.id
  let render = () => undefined
  try {
    ;({ render } = await getHost(client, container, lang))
    let settle = null
    const answered = new Promise((resolve, reject) => {
      settle = { resolve, reject }
    })
    // Awaited below; settled early when the preparation fails first
    answered.catch(() => null)
    const service = makeServiceAdapter(request, settle)
    request.signal.addEventListener('abort', () =>
      settle.reject(new IntentError('cancelled', 'Cancelled'))
    )
    const { Component, config } = await prepare(client, service)
    if (!request.signal.aborted) {
      render(
        <CozyTheme
          key={request.id}
          className="u-h-100 u-w-100"
          type={config.theme?.type}
          ignoreItself={false}
        >
          <BreakpointsProvider parentBasedIframe>
            <AlertProvider>
              <SelectionProvider clearOnLocationChange={false}>
                <Component
                  service={service}
                  intent={service.getIntent()}
                  filePickerConfig={config}
                  moveIntentConfig={config}
                  onReadyToUse={service.notifyReadyToUse}
                />
              </SelectionProvider>
            </AlertProvider>
          </BreakpointsProvider>
        </CozyTheme>
      )
    }
    return await answered
  } finally {
    activeId = null
    render(null)
  }
}
