import { useEffect, useMemo } from 'react'

import { isQueryLoading, useQuery } from 'cozy-client'

import { buildCurrentFolderQuery } from '@/components/FilePicker/queries'
import { useBreadcrumbPath } from '@/modules/breadcrumb/hooks/useBreadcrumbPath'
import { filterOutReceivedShares } from '@/modules/views/Folder/syncHelpers'

export const useLocalFolderBrowser = ({
  folderId,
  rootBreadcrumbPath,
  sharedDocumentIds,
  buildFolderQuery,
  filterReceivedShares = false,
  allLoaded = true,
  isOwner = () => false,
  onReady,
  isItemDisabled = () => false,
  getItemDisabledReason = () => null
}) => {
  const path = useBreadcrumbPath({
    currentFolderId: folderId,
    rootBreadcrumbPath,
    sharedDocumentIds,
    // the query of the picker's current folder: one request for both, and
    // without the children GET /files/:id would list
    buildFolderQuery: buildCurrentFolderQuery
  })
  const contentFolderQuery = buildFolderQuery(folderId)
  const result = useQuery(
    contentFolderQuery.definition,
    contentFolderQuery.options
  )
  const filteredResult = useMemo(
    () =>
      filterReceivedShares
        ? filterOutReceivedShares([result], allLoaded ? isOwner : null)[0]
        : result,
    [allLoaded, filterReceivedShares, isOwner, result]
  )
  const fetchStatus = isQueryLoading(filteredResult)
    ? 'loading'
    : (filteredResult.fetchStatus ?? 'loaded')

  useEffect(() => {
    if (fetchStatus !== 'loading') onReady?.()
  }, [fetchStatus, onReady])

  return {
    items: filteredResult.data ?? [],
    fetchStatus,
    hasMore: Boolean(filteredResult.hasMore),
    fetchMore: filteredResult.fetchMore ?? null,
    breadcrumbPath: path,
    isItemDisabled,
    getItemDisabledReason
  }
}

export default useLocalFolderBrowser
