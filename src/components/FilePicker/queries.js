import { Q, fetchPolicies } from 'cozy-client'

import { filePickerItemTypes } from './constants'

import { DEFAULT_SORT, SORTABLE_ATTRIBUTES } from '@/config/sort'
import { getFolderContentPartialFilter } from '@/queries/getFolderContentPartialFilter'

const FILES_DOCTYPE = 'io.cozy.files'

const defaultFetchPolicy = fetchPolicies.olderThan(30 * 1000)

const getQueryAlias = (as, sortOrder) =>
  sortOrder.attribute === DEFAULT_SORT.attribute &&
  sortOrder.order === DEFAULT_SORT.order
    ? as
    : `${as}-${sortOrder.attribute}-${sortOrder.order}`

const buildFolderQuery = (dirId, type, as, limit, sortOrder = DEFAULT_SORT) => {
  const validSortOrder = SORTABLE_ATTRIBUTES.some(
    ({ attr }) => attr === sortOrder.attribute
  )
    ? sortOrder
    : DEFAULT_SORT

  return {
    definition: () =>
      Q(FILES_DOCTYPE)
        .where({
          dir_id: dirId,
          type,
          [validSortOrder.attribute]: { $gt: null }
        })
        .partialIndex(getFolderContentPartialFilter())
        .indexFields(['dir_id', 'type', validSortOrder.attribute])
        .sortBy([
          { dir_id: validSortOrder.order },
          { type: validSortOrder.order },
          { [validSortOrder.attribute]: validSortOrder.order }
        ])
        .limitBy(limit),
    options: {
      as: getQueryAlias(as, validSortOrder),
      fetchPolicy: defaultFetchPolicy
    }
  }
}

// A document of the user's Drive is read with POST /files/_all_docs: for a
// folder, GET /files/:id (getById) would also count, list and serialize its
// first 30 children, which the pickers list with a query of their own. A
// document of a shared drive keeps its route. Read the document of the
// result with getCurrentFolderData.
export const buildCurrentFolderQuery = (folderId, driveId = null) => ({
  definition: () =>
    driveId
      ? Q(FILES_DOCTYPE).getById(folderId).sharingById(driveId)
      : Q(FILES_DOCTYPE).getByIds([folderId]),
  options: {
    as: driveId
      ? `${FILES_DOCTYPE}/${driveId}/${folderId}`
      : `${FILES_DOCTYPE}/document/${folderId}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true,
    enabled: Boolean(folderId)
  }
})

/**
 * The document of a buildCurrentFolderQuery result: a list of one for a
 * document of the user's Drive, the document for one of a shared drive.
 *
 * @returns {object|null} null when there is none (missing, or the trash)
 */
export const getCurrentFolderData = data =>
  (Array.isArray(data) ? data[0] : data) ?? null

export const buildContentFolderQuery = (dirId, sortOrder = DEFAULT_SORT) =>
  buildFolderQuery(
    dirId,
    { $gt: null },
    `buildContentFolderQuery-${dirId}`,
    100,
    sortOrder
  )

export const buildDisplayedContentFolderQuery = (
  dirId,
  displayedTypes,
  sortOrder = DEFAULT_SORT
) => {
  if (displayedTypes.length !== 1) {
    return buildContentFolderQuery(dirId, sortOrder)
  }

  const itemType = displayedTypes[0]
  const documentType =
    itemType === filePickerItemTypes.FOLDER ? 'directory' : 'file'

  return buildFolderQuery(
    dirId,
    documentType,
    `filePicker-${itemType}s-${dirId}`,
    100,
    sortOrder
  )
}
