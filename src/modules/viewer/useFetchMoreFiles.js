import { useEffect, useRef, useState } from 'react'

import logger from '@/lib/logger'

const isNearEnd = ({ currentIndex, browsableCount }) =>
  currentIndex === -1 || browsableCount - currentIndex <= 5

/**
 * Loads the next page of the files query as the viewer gets near the end of the
 * loaded files, or does not find the file shown among them.
 */
export const useFetchMoreFiles = ({
  filesQuery,
  fileId,
  currentIndex,
  browsableCount
}) => {
  const { hasMore, fetchMore, bookmark, data } = filesQuery
  const shouldFetchMore = hasMore && isNearEnd({ currentIndex, browsableCount })
  // A page of pointers advances the query cursor without adding a viewer neighbour.
  const pageCursor = bookmark ?? data?.length
  const fetchingCursor = useRef(null)
  // The file shown when a page failed to load: moving to another one retries
  const [failedFileId, setFailedFileId] = useState(null)
  useEffect(() => {
    if (!shouldFetchMore || failedFileId === fileId) return
    if (fetchingCursor.current === pageCursor) return
    const fetchNextPage = async () => {
      fetchingCursor.current = pageCursor
      setFailedFileId(null)
      try {
        await fetchMore()
      } catch (error) {
        logger.warn('Failed to load more files in the viewer', error)
        setFailedFileId(fileId)
      } finally {
        if (fetchingCursor.current === pageCursor) fetchingCursor.current = null
      }
    }
    fetchNextPage()
  }, [shouldFetchMore, pageCursor, fetchMore, fileId, failedFileId])
}
