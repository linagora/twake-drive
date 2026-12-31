import { useEffect, useState, useMemo } from 'react'

import { useClient } from 'cozy-client'
import { isSharingShortcut } from 'cozy-client/dist/models/file'
import { useDataProxy } from 'cozy-dataproxy-lib'

import { useSettingsFolderIds } from '@/hooks/useSettingsFolderIds'
import logger from '@/lib/logger'
import { isInFolders } from '@/lib/settingsFolder'
import { buildRecentQuery } from '@/queries'

const computeFetchStatus = ({ folderIds, foldersError, fetchStatus }) => {
  if (foldersError) return 'failed'
  if (folderIds === null) return 'loading'
  return fetchStatus
}

const useDataProxyRecents = () => {
  const [recents, setRecents] = useState([])
  const [fetchStatus, setFetchStatus] = useState('loading')
  const [error, setError] = useState(null)
  const dataProxy = useDataProxy()
  const client = useClient()

  const recentQuery = useMemo(() => buildRecentQuery(), [])

  useEffect(() => {
    let isCurrent = true
    const fetchRecents = async () => {
      setFetchStatus('loading')
      setError(null)

      if (dataProxy.dataProxyServicesAvailable) {
        try {
          const data = await dataProxy.recents()
          if (!isCurrent) return
          setRecents(data || [])
          setFetchStatus('loaded')
          return
        } catch (err) {
          if (!isCurrent) return
          logger.error('Error fetching recents from dataproxy', err)
        }
      }

      if (client) {
        try {
          const result = await client.fetchQueryAndGetFromState({
            definition: recentQuery.definition(),
            options: recentQuery.options
          })
          if (!isCurrent) return
          setRecents(result?.data || [])
          setFetchStatus('loaded')
        } catch (err) {
          if (!isCurrent) return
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
    return () => {
      isCurrent = false
    }
  }, [dataProxy, client, recentQuery])

  const { folderIds, error: foldersError } = useSettingsFolderIds()

  const data = useMemo(() => {
    if (folderIds === null) return []
    return recents.filter(
      file => !isSharingShortcut(file) && !isInFolders(folderIds, file)
    )
  }, [recents, folderIds])

  return {
    data,
    fetchStatus: computeFetchStatus({ folderIds, foldersError, fetchStatus }),
    error: foldersError ?? error
  }
}

export default useDataProxyRecents
