import PropTypes from 'prop-types'
import React, { createContext } from 'react'

// DataProxy starts its own app in a hidden iframe (an intent, its page, its
// SharedWorker): it shares the renderer with the page and slows down whatever
// loads at the same time. The intents only need it in the file picker's
// recents, so they defer it there instead of starting it on every intent.
// This module does not import cozy-dataproxy-lib: WithDataProxy does, and the
// intents load it with the recents that use it.
export const DeferredDataProxyContext = createContext(false)

/** Marks a tree whose DataProxy starts only where WithDataProxy asks for it. */
export const DeferredDataProxy = ({ children }) => (
  <DeferredDataProxyContext.Provider value={true}>
    {children}
  </DeferredDataProxyContext.Provider>
)

DeferredDataProxy.propTypes = {
  children: PropTypes.node
}
