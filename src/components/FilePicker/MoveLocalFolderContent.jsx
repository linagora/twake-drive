import PropTypes from 'prop-types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useBreadcrumbPath } from '@/modules/breadcrumb/hooks/useBreadcrumbPath'
import { useDriveQueries } from '@/modules/views/Drive/useDriveQueries'
import { sortFiles } from '@/modules/views/Folder/sortFiles'
import { filterOutReceivedShares } from '@/modules/views/Folder/syncHelpers'

const getNextMovePage = results => {
  const [folders, files] = results
  const hasLoadedAllFolders =
    folders.fetchStatus === 'loaded' && !folders.hasMore
  const failedSource = results.find(result => result.fetchStatus === 'failed')
  const source = failedSource ?? (hasLoadedAllFolders ? files : folders)
  const hasMore = Boolean(source.hasMore)
  return {
    hasMore,
    fetchNext: hasMore || failedSource ? source.fetchMore : null,
    canRetry: Boolean(failedSource)
  }
}

const useMovePageLoading = (nextPage, shouldFillList) => {
  const { fetchNext, hasMore, canRetry } = nextPage
  const [fetchingMore, setFetchingMore] = useState(false)
  const fetchingRef = useRef(false)
  const fetchMore = useCallback(async () => {
    if (fetchingRef.current || !fetchNext) return
    fetchingRef.current = true
    setFetchingMore(true)
    try {
      await fetchNext()
    } catch {
      return
    } finally {
      fetchingRef.current = false
      setFetchingMore(false)
    }
  }, [fetchNext])
  const canLoadMore = hasMore && !fetchingMore
  useEffect(() => {
    if (shouldFillList && canLoadMore) void fetchMore()
  }, [shouldFillList, canLoadMore, fetchMore])
  return {
    fetchMore,
    fetchingMore,
    onRetry: canRetry ? fetchMore : null
  }
}

const useMovePagination = (queries, hasItems) => {
  const { allResults, isInError, isLoading, isPending } = queries
  const nextPage = getNextMovePage(allResults)
  const awaitingResults = isLoading || isPending
  const needsFirstRow = !hasItems && !isInError
  const shouldFillList = needsFirstRow && !awaitingResults
  const { fetchMore, fetchingMore, onRetry } = useMovePageLoading(
    nextPage,
    shouldFillList
  )
  const isWaitingForPage = awaitingResults || fetchingMore || nextPage.hasMore
  const isWaitingForFirstRow = needsFirstRow && isWaitingForPage
  const fetchStatus = isInError
    ? 'failed'
    : isWaitingForFirstRow
      ? 'loading'
      : 'loaded'
  return {
    isReady: hasItems || !awaitingResults,
    fetchStatus,
    hasMore: nextPage.hasMore,
    fetchMore,
    onRetry
  }
}

const MoveLocalFolderContent = ({
  folderId,
  rootBreadcrumbPath,
  sharedDocumentIds,
  isItemDisabled,
  isItemIncluded,
  filterReceivedShares,
  allLoaded,
  isOwner,
  renderFilePickerContent,
  getItemDisabledReason,
  additionalItems,
  sortOrder
}) => {
  const breadcrumbPath = useBreadcrumbPath({
    currentFolderId: folderId,
    rootBreadcrumbPath,
    sharedDocumentIds
  })
  const queries = useDriveQueries(folderId, sortOrder)
  const { allResults } = queries
  const results =
    filterReceivedShares && allLoaded
      ? filterOutReceivedShares(allResults, isOwner)
      : allResults
  const items = useMemo(() => {
    const fetched = results.flatMap(result => result.data ?? [])
    const ids = new Set(fetched.map(item => item._id))
    const added = additionalItems.filter(
      item => item?.dir_id === folderId && !ids.has(item._id)
    )
    const visible = [...fetched, ...added].filter(isItemIncluded)
    return sortFiles(visible, sortOrder)
  }, [results, additionalItems, folderId, isItemIncluded, sortOrder])
  const pagination = useMovePagination(queries, items.length > 0)
  return renderFilePickerContent({
    items,
    breadcrumbPath,
    isItemDisabled,
    getItemDisabledReason,
    ...pagination
  })
}

MoveLocalFolderContent.propTypes = {
  folderId: PropTypes.string.isRequired,
  rootBreadcrumbPath: PropTypes.object.isRequired,
  sharedDocumentIds: PropTypes.arrayOf(PropTypes.string),
  isItemDisabled: PropTypes.func.isRequired,
  isItemIncluded: PropTypes.func.isRequired,
  filterReceivedShares: PropTypes.bool.isRequired,
  allLoaded: PropTypes.bool.isRequired,
  isOwner: PropTypes.func.isRequired,
  renderFilePickerContent: PropTypes.func.isRequired,
  getItemDisabledReason: PropTypes.func.isRequired,
  additionalItems: PropTypes.arrayOf(PropTypes.object),
  sortOrder: PropTypes.shape({
    attribute: PropTypes.string.isRequired,
    order: PropTypes.string.isRequired
  }).isRequired
}

export default MoveLocalFolderContent
