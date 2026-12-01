import { useEffect, useState, useMemo } from 'react'

import { useClient } from 'cozy-client'
import { isSharingShortcut } from 'cozy-client/dist/models/file'
import { useDataProxy } from 'cozy-dataproxy-lib'

import logger from '@/lib/logger'
import { buildRecentQuery } from '@/queries'

const useDataProxyRecents = () => {
  const [recents, setRecents] = useState([])
  const [fetchStatus, setFetchStatus] = useState('loading')
  const [error, setError] = useState(null)
  const dataProxy = useDataProxy()
  const client = useClient()

  const recentQuery = useMemo(() => buildRecentQuery(), [])

  useEffect(() => {
    const fetchRecents = async () => {
      setFetchStatus('loading')
      setError(null)

      if (dataProxy.dataProxyServicesAvailable) {
        try {
          const data = await dataProxy.recents()
          setRecents(data || [])
          setFetchStatus('loaded')
          return
        } catch (err) {
          logger.error('Error fetching recents from dataproxy', err)
        }
      }

      if (client) {
        try {
          const result = await client.fetchQueryAndGetFromState({
            definition: recentQuery.definition(),
            options: recentQuery.options
          })
          setRecents(result?.data || [])
          setFetchStatus('loaded')
        } catch (err) {
          logger.warn('Error fetching recents from fallback query', err)
          setError(err)
          setFetchStatus('error')
        }
      } else {
        setError(new Error('Client not available'))
        setFetchStatus('error')
      }
    }

    fetchRecents()
  }, [dataProxy, client, recentQuery])

  const data = useMemo(
    () => recents.filter(file => !isSharingShortcut(file)),
    [recents]
  )

  return { data, fetchStatus, error }
}

export default useDataProxyRecents
