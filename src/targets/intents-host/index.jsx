/* eslint-disable import/order */

// The intents host (intents V2): the one page serving every intent of Drive
// through an intent channel. It eagerly loads cozy-client only: each handler
// loads what it needs on first use, so a LOOKUP never loads React, the
// sharing, the realtime or the dataproxy.
import 'whatwg-fetch'

import CozyClient from 'cozy-client'
import { serveIntents } from '@linagora/twake-sdk'

import appMetadata from '@/lib/appMetadata'
import { schema } from '@/lib/doctypes'
import { makeIntentHostHandlers } from '@/modules/services/host/handlers'

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('main')
  const data = JSON.parse(root.dataset.cozy)

  const protocol = window.location ? window.location.protocol : 'https:'
  const client = new CozyClient({
    uri: `${protocol}//${data.domain}`,
    token: data.token,
    appMetadata,
    schema
  })

  serveIntents({
    handlers: makeIntentHostHandlers({
      client,
      container: root,
      lang: data.locale
    })
  })
})
