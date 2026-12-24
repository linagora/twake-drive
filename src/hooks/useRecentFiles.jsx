import { useEffect, useState, useMemo } from 'react'

import { useClient } from 'cozy-client'
import { isSharingShortcut } from 'cozy-client/dist/models/file'
import { useDataProxy } from 'cozy-dataproxy-lib'
import flag from 'cozy-flags'

import logger from '@/lib/logger'
import {
  isInFolders,
  makeSettingsFolderIds,
  SETTINGS_FOLDER_FLAG
} from '@/lib/settingsFolder'
import { buildRecentQuery, buildSettingsFoldersQuery } from '@/queries'

const fetchSettingsFolderIds = async client =>
  makeSettingsFolderIds(
    await client.queryAll(buildSettingsFoldersQuery().definition())
  )

const withoutFilesIn = (folderIds, files) =>
  folderIds ? files.filter(file => !isInFolders(folderIds, file)) : files

const useDataProxyRecents = () => {
  const [recents, setRecents] = useState([])
  const [fetchStatus, setFetchStatus] = useState('loading')
  const [error, setError] = useState(null)
  const dataProxy = useDataProxy()
  const client = useClient()
  const isSettingsFolderHidden = Boolean(flag(SETTINGS_FOLDER_FLAG))

  const recentQuery = useMemo(() => buildRecentQuery(), [])

  useEffect(() => {
    let isCurrent = true
    const fetchRecents = async () => {
      setFetchStatus('loading')
      setError(null)

      let settingsFolderIds = null
      if (isSettingsFolderHidden && client) {
        // Rows loaded before the flag may hold files of /Settings.
        setRecents([])
        try {
          settingsFolderIds = await fetchSettingsFolderIds(client)
        } catch (err) {
          if (!isCurrent) return
          logger.warn('Error fetching the Settings folders', err)
          setError(err)
          setFetchStatus('error')
          return
        }
        if (!isCurrent) return
      }

      if (dataProxy.dataProxyServicesAvailable) {
        try {
          const data = await dataProxy.recents()
          if (!isCurrent) return
          setRecents(withoutFilesIn(settingsFolderIds, data || []))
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
          setRecents(withoutFilesIn(settingsFolderIds, result?.data || []))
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
  }, [dataProxy, client, recentQuery, isSettingsFolderHidden])

  const data = useMemo(
    () => recents.filter(file => !isSharingShortcut(file)),
    [recents]
  )

  return { data, fetchStatus, error }
}

export default useDataProxyRecents
