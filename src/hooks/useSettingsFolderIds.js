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

/**
 * Ids of /Settings and its subfolders, when the Drive root hides them.
 *
 * `folderIds` is an empty set when they are shown, and `null` until all of
 * them are loaded, so that no file of theirs shows meanwhile.
 */
export const useSettingsFolderIds = () => {
  const isHidden = Boolean(flag(SETTINGS_FOLDER_FLAG))
  const { data, fetchStatus, hasMore, fetchMore, lastError } = useQuery(
    settingsFoldersQuery.definition,
    { ...settingsFoldersQuery.options, enabled: isHidden }
  )
  const isComplete = fetchStatus === 'loaded' && !hasMore

  useEffect(() => {
    if (isHidden && fetchStatus === 'loaded' && hasMore) {
      fetchMoreAndForget(fetchMore)
    }
  }, [isHidden, fetchStatus, hasMore, fetchMore])

  const folderIds = useMemo(() => {
    if (!isHidden) return NO_FOLDER_IDS
    return isComplete ? makeSettingsFolderIds(data ?? []) : null
  }, [isHidden, isComplete, data])

  const error =
    isHidden && fetchStatus === 'failed'
      ? (lastError ?? new Error('Failed to load the Settings folders'))
      : null

  return { folderIds, error }
}
