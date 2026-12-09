import { useQuery } from 'cozy-client'

import { getCurrentFolderData } from '@/components/FilePicker/queries'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFolderQuery
} from '@/queries'

// A folder of the user's Drive is read with buildLocalQuery (by default
// GET /files/:id). Its answer may be the folder or a list of it (the pickers
// read it with POST /files/_all_docs, see buildCurrentFolderQuery).
export const fetchFolder = async ({
  client,
  folderId,
  driveId,
  buildLocalQuery = buildFileOrFolderByIdQuery
}) => {
  const folderQuery = driveId
    ? buildSharedDriveFolderQuery({ driveId, folderId })
    : buildLocalQuery(folderId)
  const { options, definition } = folderQuery
  const folderQueryResults = await client.fetchQueryAndGetFromState({
    definition: definition(),
    options
  })
  return getCurrentFolderData(folderQueryResults.data)
}

/**
 * Hook to fetch a folder from cozy stack
 *
 * @param {Object} params - The parameters for the function.
 * @param {string} params.folderId - The ID of the folder to fetch.
 * @param {string} [params.driveId] - The ID of the shared drive to fetch the folder from.
 * @param {Function} [params.buildLocalQuery] - The query of a folder of the user's Drive.
 * @returns {{ folder: import('cozy-client/types/types').IOCozyFolder, fetchStatus: string }} The folder data and the query fetch status.
 */
export const useFolder = ({
  folderId,
  driveId,
  buildLocalQuery = buildFileOrFolderByIdQuery
}) => {
  const folderQuery = driveId
    ? buildSharedDriveFolderQuery({ driveId, folderId })
    : buildLocalQuery(folderId)
  const { options, definition } = folderQuery
  const folderQueryResults = useQuery(definition, options)
  return {
    folder: getCurrentFolderData(folderQueryResults.data) ?? undefined,
    fetchStatus: folderQueryResults.fetchStatus
  }
}
