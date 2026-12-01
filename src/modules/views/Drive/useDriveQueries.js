import { useQuery } from 'cozy-client'

import { buildDriveFolderQueries } from '@/queries'

function useDriveQuery({ definition, options }) {
  return useQuery(definition, {
    ...options,
    // Subscribe to an in-flight prefetch without taking ownership of its rejection.
    fetchPolicy: state =>
      state?.fetchStatus !== 'loading' && options.fetchPolicy(state)
  })
}

const fetchStatusMatches = (results, predicate) => results.some(predicate)

/**
 * Runs the directory + file queries for the Drive view and folds their
 * `fetchStatus` into the three derived flags the view needs.
 *
 * The directory query overrides a `size` sort with `DEFAULT_SORT`, since
 * sorting directories by size has no meaningful definition.
 */
export const useDriveQueries = (currentFolderId, sortOrder) => {
  const [folderQuery, fileQuery] = buildDriveFolderQueries(
    currentFolderId,
    sortOrder
  )
  const foldersResult = useDriveQuery(folderQuery)
  const filesResult = useDriveQuery(fileQuery)

  const allResults = [foldersResult, filesResult]
  return {
    allResults,
    isInError: fetchStatusMatches(allResults, r => r.fetchStatus === 'failed'),
    isLoading: fetchStatusMatches(
      allResults,
      r => r.fetchStatus === 'loading' && !r.lastUpdate
    ),
    isPending: fetchStatusMatches(allResults, r => r.fetchStatus === 'pending')
  }
}
