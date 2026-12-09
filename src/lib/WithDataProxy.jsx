import PropTypes from 'prop-types'
import React, { useContext } from 'react'

import { DataProxyProvider } from 'cozy-dataproxy-lib'

import { DeferredDataProxyContext } from '@/lib/DeferredDataProxy'
import { DOCTYPE_APPS, DOCTYPE_CONTACTS, DOCTYPE_FILES } from '@/lib/doctypes'

export const DATAPROXY_OPTIONS = {
  doctypes: [DOCTYPE_FILES, DOCTYPE_CONTACTS, DOCTYPE_APPS]
}

/**
 * Starts DataProxy for its children in a tree that deferred it; elsewhere the
 * application's own DataProxyProvider is already above them.
 */
export const WithDataProxy = ({ children }) => {
  const deferred = useContext(DeferredDataProxyContext)
  if (!deferred) return children
  return (
    <DataProxyProvider options={DATAPROXY_OPTIONS}>
      {children}
    </DataProxyProvider>
  )
}

WithDataProxy.propTypes = {
  children: PropTypes.node
}
