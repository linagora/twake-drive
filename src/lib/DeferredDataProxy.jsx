import PropTypes from 'prop-types'
import React, { createContext, useContext } from 'react'

import { DataProxyProvider } from 'cozy-dataproxy-lib'

import { DOCTYPE_APPS, DOCTYPE_CONTACTS, DOCTYPE_FILES } from '@/lib/doctypes'

// DataProxy starts its own app in a hidden iframe (an intent, its page, its
// SharedWorker): it shares the renderer with the page and slows down whatever
// loads at the same time. The intents only need it in the file picker's
// recents, so they defer it there instead of starting it on every intent.
const DeferredDataProxyContext = createContext(false)

export const DATAPROXY_OPTIONS = {
  doctypes: [DOCTYPE_FILES, DOCTYPE_CONTACTS, DOCTYPE_APPS]
}

/** Marks a tree whose DataProxy starts only where WithDataProxy asks for it. */
export const DeferredDataProxy = ({ children }) => (
  <DeferredDataProxyContext.Provider value={true}>
    {children}
  </DeferredDataProxyContext.Provider>
)

DeferredDataProxy.propTypes = {
  children: PropTypes.node
}

/**
 * Starts DataProxy for its children in a tree that deferred it; elsewhere the
 * application's own DataProxyProvider is already above them.
 */
export const WithDataProxy = ({ children }) => {
  const deferred = useContext(DeferredDataProxyContext)
  if (!deferred) return children
  return (
    <DataProxyProvider options={DATAPROXY_OPTIONS}>{children}</DataProxyProvider>
  )
}

WithDataProxy.propTypes = {
  children: PropTypes.node
}
