import 'whatwg-fetch'

import CozyClient from 'cozy-client'

import appMetadata from '@/lib/appMetadata'
import { schema } from '@/lib/doctypes'
import registerClientPlugins from '@/lib/registerClientPlugins'

/** The data cozy-stack renders in the page of an intent, and its client. */
export const createIntentClient = () => {
  const root = document.getElementById('main')
  const data = JSON.parse(root.dataset.cozy)
  const protocol = window.location ? window.location.protocol : 'https:'
  const client = new CozyClient({
    uri: `${protocol}//${data.domain}`,
    token: data.token,
    appMetadata,
    schema
  })
  registerClientPlugins(client)
  return { root, data, client }
}
