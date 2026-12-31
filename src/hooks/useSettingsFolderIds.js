import { useEffect, useMemo } from 'react'

import { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import logger from '@/lib/logger'
import {
  SETTINGS_FOLDER_FLAG,
  makeSettingsFolderIds
} from '@/lib/settingsFolder'
import { buildSettingsFoldersQuery } from '@/queries'

const settingsFoldersQuery = buildSettingsFoldersQuery()

const NO_FOLDER_IDS = new Set()

const fetchMoreAndForget = async fetchMore => {
  try {
    await fetchMore()
  } catch (error) {
    logger.warn('Failed to load more Settings folders', error)
  }
}

const findLookupError = ({ fetchStatus, lastError }) =>
  fetchStatus === 'failed'
    ? (lastError ?? new Error('Failed to load the Settings folders'))
    : null

const useAllSettingsFolders = isHidden => {
  const result = useQuery(settingsFoldersQuery.definition, {
    ...settingsFoldersQuery.options,
    enabled: isHidden
  })
  const { fetchStatus, hasMore, fetchMore, lastUpdate } = result
  const isLoaded = isHidden && fetchStatus === 'loaded'

  useEffect(() => {
    if (isLoaded && hasMore) fetchMoreAndForget(fetchMore)
  }, [isLoaded, hasMore, fetchMore])

  // A refresh keeps lastUpdate: the folders already known stay in use.
  return { ...result, isComplete: isHidden && Boolean(lastUpdate) && !hasMore }
}

/**
 * Ids of /Settings and its subfolders, when the Drive root hides them.
 *
 * `folderIds` is an empty set when they are shown, and `null` until all of
 * them are loaded, so that no file of theirs shows meanwhile.
 */
export const useSettingsFolderIds = () => {
  const isHidden = Boolean(flag(SETTINGS_FOLDER_FLAG))
  const folders = useAllSettingsFolders(isHidden)
  const { data, isComplete } = folders

  const folderIds = useMemo(() => {
    if (!isHidden) return NO_FOLDER_IDS
    return isComplete ? makeSettingsFolderIds(data ?? []) : null
  }, [isHidden, isComplete, data])

  return {
    folderIds,
    error: isHidden && !isComplete ? findLookupError(folders) : null
  }
}
