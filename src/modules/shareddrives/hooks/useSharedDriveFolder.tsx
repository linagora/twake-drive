import debounce from 'lodash/debounce'
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'

import { useClient } from 'cozy-client'
import type { IOCozyFile } from 'cozy-client/types/types'
import CozyRealtime from 'cozy-realtime'

import { paginatedStatById, type PaginatedStatByIdResult } from '@/lib/files'
import logger from '@/lib/logger'
import { buildSharedDriveFolderQuery } from '@/queries'
import type { QueryConfig } from '@/queries'

interface SharedDriveFolderProps {
  driveId: string
  folderId: string
}

interface SharedDriveFolderReturn {
  // FIXME: We should use useQuery hook here but it doesn't allow to get included data
  // See https://github.com/cozy/cozy-client/issues/1620
  sharedDriveQuery: QueryConfig
  sharedDriveResult: {
    data?: IOCozyFile[] | null
    included?: IOCozyFile[] | null
    folder?: IOCozyFile
  }
  fetchStatus: 'loading' | 'loaded' | 'failed'
  // Timestamp of the last successful load, kept across in-folder refreshes.
  // The folder view uses it (like cozy-client's query lastUpdate) to avoid
  // dropping an already-loaded folder back to the loading skeleton on refetch.
  lastUpdate: number | null
  hasMore: boolean
  fetchMore: () => Promise<boolean | null>
}

const useSharedDriveFolder = ({
  driveId,
  folderId
}: SharedDriveFolderProps): SharedDriveFolderReturn => {
  const client = useClient()
  const [sharedDriveResult, setSharedDriveResult] = useState<
    SharedDriveFolderReturn['sharedDriveResult']
  >({ data: undefined })
  const [fetchStatus, setFetchStatus] =
    useState<SharedDriveFolderReturn['fetchStatus']>('loading')
  const [lastUpdate, setLastUpdate] = useState<number | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const nextCursorRef = useRef<string | null>(null)
  const pagingGeneration = useRef<number | null>(null)
  const latestRefresh = useRef<Promise<void> | null>(null)
  const fetchGeneration = useRef(0)
  const loadedPagesCount = useRef(0)

  const sharedDriveQuery = useMemo(
    () =>
      buildSharedDriveFolderQuery({
        driveId,
        folderId
      }),
    [driveId, folderId]
  )

  // Only called once the client is there: every caller below checks it first
  const statById = useMemo(
    () => paginatedStatById(client!, driveId),
    [client, driveId]
  )

  // Forget the previous folder's load when navigating to a different folder so
  // its first load shows the skeleton. Within the same folder lastUpdate is
  // kept, so an in-folder refetch (realtime, or a re-run of the effect below)
  // never drops the view back to the skeleton.
  useEffect(() => {
    setLastUpdate(null)
  }, [driveId, folderId])

  useEffect(() => {
    const fetchSharedDriveFolder = async (
      pagesToLoad = 1,
      { isRefresh = false }: { isRefresh?: boolean } = {}
    ): Promise<void> => {
      fetchGeneration.current += 1
      const currentGeneration = fetchGeneration.current

      // On a realtime-triggered refresh, keep the current list and cursor on
      // screen and refetch in the background; only swap once the new data
      // arrives. Wiping to a loading state here would replace the list with the
      // loading skeleton on every realtime event and make the view blink while
      // files are being added.
      if (!isRefresh) {
        setSharedDriveResult({ data: undefined, included: undefined })
        setFetchStatus('loading')
        nextCursorRef.current = null
        setNextCursor(null)
        loadedPagesCount.current = 0
      }

      try {
        let allIncluded: IOCozyFile[] = []
        let folder: IOCozyFile | undefined
        let cursor: string | null = null
        let pagesLoaded = 0

        for (let page = 0; page < pagesToLoad; page++) {
          const result: PaginatedStatByIdResult = await statById(
            folderId,
            cursor
          )
          folder = result.folder
          const included = result.included ?? []
          allIncluded = [...allIncluded, ...included]
          cursor = result.nextCursor
          pagesLoaded += 1
          if (
            !result.nextCursor ||
            fetchGeneration.current !== currentGeneration
          )
            break
        }

        if (fetchGeneration.current === currentGeneration) {
          setSharedDriveResult({ included: allIncluded, folder })
          setFetchStatus('loaded')
          setLastUpdate(Date.now())
          nextCursorRef.current = cursor
          setNextCursor(cursor)
          loadedPagesCount.current = pagesLoaded
        }
      } catch (error) {
        logger.error('Error fetching shared drive folder:', error)
        // A failed background refresh keeps the data already on screen rather
        // than dropping the user into an error state. But if nothing has loaded
        // yet (a refresh racing the very first load), surface the error instead
        // of leaving the view stuck on the loading skeleton.
        const hasLoadedData = loadedPagesCount.current > 0
        if (
          fetchGeneration.current === currentGeneration &&
          (!isRefresh || !hasLoadedData)
        ) {
          setSharedDriveResult({ data: undefined, included: undefined })
          setFetchStatus('failed')
          nextCursorRef.current = null
          setNextCursor(null)
        }
      }
    }

    if (client && driveId && folderId) {
      void fetchSharedDriveFolder()
    }

    const debouncedFetch = debounce(() => {
      latestRefresh.current = fetchSharedDriveFolder(
        Math.max(1, loadedPagesCount.current),
        {
          isRefresh: true
        }
      )
    }, 500)

    let realtime: CozyRealtime | undefined
    if (client && driveId) {
      realtime = new CozyRealtime({ client, sharedDriveId: driveId })
      realtime.subscribe('updated', 'io.cozy.files', debouncedFetch)
      realtime.subscribe('created', 'io.cozy.files', debouncedFetch)
      realtime.subscribe('deleted', 'io.cozy.files', debouncedFetch)
      // Events fired while the socket is down or not yet subscribed are lost
      // (the shared-drive realtime channel replays nothing): catch up with a
      // background refetch on every (re)connect.
      realtime.on('ready', debouncedFetch)
    }

    return (): void => {
      fetchGeneration.current += 1
      latestRefresh.current = null
      if (realtime) {
        realtime.removeListener('ready', debouncedFetch)
        realtime.stop()
      }
      debouncedFetch.cancel()
    }
  }, [client, driveId, folderId, statById])

  const fetchMore = useCallback(async (): Promise<boolean | null> => {
    const currentGeneration = fetchGeneration.current
    if (
      pagingGeneration.current === currentGeneration ||
      !nextCursorRef.current ||
      !client
    )
      return null
    pagingGeneration.current = currentGeneration

    try {
      // A refresh may replace or remove the cursor the user is retrying.
      if (latestRefresh.current) await latestRefresh.current
      if (
        fetchGeneration.current !== currentGeneration ||
        !nextCursorRef.current
      )
        return null
      const { included, nextCursor: cursor } = await statById(
        folderId,
        nextCursorRef.current
      )
      if (fetchGeneration.current !== currentGeneration) return null

      setSharedDriveResult(prev => ({
        ...prev,
        included: [...(prev.included ?? []), ...included]
      }))
      nextCursorRef.current = cursor
      setNextCursor(cursor)
      loadedPagesCount.current += 1
      return true
    } catch (error) {
      if (fetchGeneration.current !== currentGeneration) return null
      logger.error('Error fetching more shared drive files:', error)
      return false
    } finally {
      if (pagingGeneration.current === currentGeneration)
        pagingGeneration.current = null
    }
  }, [client, folderId, statById])

  const hasMore = Boolean(nextCursor)

  return {
    sharedDriveQuery,
    sharedDriveResult,
    fetchStatus,
    lastUpdate,
    hasMore,
    fetchMore
  }
}

export { useSharedDriveFolder }
