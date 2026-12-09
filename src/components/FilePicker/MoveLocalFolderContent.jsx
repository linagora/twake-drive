import PropTypes from 'prop-types'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useSharingContext } from 'cozy-sharing'

import { buildCurrentFolderQuery } from './queries'

import { useBreadcrumbPath } from '@/modules/breadcrumb/hooks/useBreadcrumbPath'
import { useDriveQueries } from '@/modules/views/Drive/useDriveQueries'
import { sortFiles } from '@/modules/views/Folder/sortFiles'
import { isReceivedShare } from '@/modules/views/Folder/syncHelpers'

const useMoveDocuments = (folders, files) => {
  // The picker needs the stored documents, not hydrated old-version relationships.
  // cozy-client can return new arrays for the same document references on render.
  const listed = [
    ...(folders.storeData ?? folders.data ?? []),
    ...(files.storeData ?? files.data ?? [])
  ]
  const previous = useRef([])
  const documents =
    previous.current.length === listed.length &&
    listed.every((doc, index) => doc === previous.current[index])
      ? previous.current
      : listed
  useEffect(() => {
    previous.current = documents
  }, [documents])
  return documents
}

const getNextMovePage = results => {
  const [folders, files] = results
  const hasLoadedAllFolders =
    folders.fetchStatus === 'loaded' && !folders.hasMore
  const failedSource = results.find(result => result.fetchStatus === 'failed')
  const source = failedSource ?? (hasLoadedAllFolders ? files : folders)
  const hasMore = Boolean(source.hasMore)
  const page = source.bookmark ?? source.data?.length ?? 0
  return {
    key: `${source === folders ? 'folders' : 'files'}:${page}`,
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
    canLoadMore,
    onRetry: canRetry ? fetchMore : null
  }
}

const getMoveFetchStatus = ({ isInError, hasItems, isWaitingForPage }) => {
  if (isInError) return 'failed'
  return !hasItems && isWaitingForPage ? 'loading' : 'loaded'
}

const useMovePagination = (queries, hasItems) => {
  const { allResults, isInError, isLoading, isPending } = queries
  const nextPage = getNextMovePage(allResults)
  const awaitingResults = isLoading || isPending
  const needsFirstRow = !hasItems && !isInError
  const shouldFillList = needsFirstRow && !awaitingResults
  const { fetchMore, fetchingMore, canLoadMore, onRetry } = useMovePageLoading(
    nextPage,
    shouldFillList
  )
  const isWaitingForPage = awaitingResults || fetchingMore || nextPage.hasMore
  const fetchStatus = getMoveFetchStatus({
    isInError,
    hasItems,
    isWaitingForPage
  })
  return {
    isReady: hasItems || !awaitingResults,
    fetchStatus,
    hasMore: canLoadMore,
    nextPageKey: nextPage.key,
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
  renderFilePickerContent,
  getItemDisabledReason,
  additionalItems,
  sortOrder
}) => {
  const sharing = useSharingContext()
  const breadcrumbPath = useBreadcrumbPath({
    currentFolderId: folderId,
    rootBreadcrumbPath,
    sharedDocumentIds,
    // the query of the picker's current folder: one request for both, and
    // without the children GET /files/:id would list
    buildFolderQuery: buildCurrentFolderQuery
  })
  const queries = useDriveQueries(folderId, sortOrder)
  const [folders, files] = queries.allResults
  const listed = useMoveDocuments(folders, files)
  const items = useMemo(() => {
    const isOwner = allLoaded ? sharing.isOwner : null
    const fetched = filterReceivedShares
      ? listed.filter(item => !isReceivedShare(item, isOwner))
      : listed
    const ids = new Set(fetched.map(item => item._id))
    const added = additionalItems.filter(
      item => item?.dir_id === folderId && !ids.has(item._id)
    )
    const visible = [...fetched, ...added].filter(isItemIncluded)
    return sortFiles(visible, sortOrder)
  }, [
    listed,
    filterReceivedShares,
    allLoaded,
    sharing,
    additionalItems,
    folderId,
    isItemIncluded,
    sortOrder
  ])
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
  renderFilePickerContent: PropTypes.func.isRequired,
  getItemDisabledReason: PropTypes.func.isRequired,
  additionalItems: PropTypes.arrayOf(PropTypes.object),
  sortOrder: PropTypes.shape({
    attribute: PropTypes.string.isRequired,
    order: PropTypes.string.isRequired
  }).isRequired
}

export default MoveLocalFolderContent
