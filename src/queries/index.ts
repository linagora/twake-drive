import CozyClient, { Q, QueryDefinition } from 'cozy-client'
import { QueryOptions } from 'cozy-client/types/types'
import flag from 'cozy-flags'

import { getFolderContentPartialFilter } from './getFolderContentPartialFilter'

import { DEFAULT_SORT } from '@/config/sort'
import {
  ROOT_DIR_ID,
  SETTINGS_DIR_PATH,
  TRASH_DIR_ID
} from '@/constants/config'
import {
  DOCTYPE_AI_CHAT_ASSISTANTS,
  DOCTYPE_ALBUMS,
  DOCTYPE_APPS,
  DOCTYPE_FILES_RECENTS,
  DOCTYPE_FILES_SETTINGS,
  DOCTYPE_FILES_VERSIONS,
  NEXTCLOUD_MIGRATIONS_DOCTYPE
} from '@/lib/doctypes'
import { DOWNLOADS_FOLDER_ID } from '@/lib/magicFolders'
import { formatFolderQueryId } from '@/lib/queries'

export interface QueryConfig {
  definition: () => QueryDefinition
  options: QueryOptions
}

type QueryBuilder<T = void> = (params: T) => QueryConfig

interface buildDriveQueryParams {
  currentFolderId: string
  type: string
  sortAttribute: string
  sortOrder: string
}

// Needs to be less than 10 minutes, since "thumbnails" links
// are only valid for 10 minutes.
// cf https://github.com/cozy/cozy-doctypes/blob/master/docs/io.cozy.files.md#files
const DEFAULT_CACHE_TIMEOUT_QUERIES = 9 * 60 * 1000
const defaultFetchPolicy = CozyClient.fetchPolicies.olderThan(
  DEFAULT_CACHE_TIMEOUT_QUERIES
)

export const buildDriveQuery: QueryBuilder<buildDriveQueryParams> = ({
  currentFolderId,
  type,
  sortAttribute,
  sortOrder
}) => ({
  definition: (): QueryDefinition =>
    Q('io.cozy.files')
      .where({
        dir_id: currentFolderId,
        type,
        [sortAttribute]: { $gt: null }
      })
      .partialIndex(getFolderContentPartialFilter())
      .indexFields(['dir_id', 'type', sortAttribute])
      .sortBy([
        { dir_id: sortOrder },
        { type: sortOrder },
        { [sortAttribute]: sortOrder }
      ])
      .limitBy(100),
  options: {
    as: formatFolderQueryId(type, currentFolderId, sortAttribute, sortOrder),
    fetchPolicy: defaultFetchPolicy
  }
})

/** Directories have no sortable size; use their normal name order instead. */
export function buildDriveFolderQueries(
  currentFolderId: string,
  sort: { attribute: string; order: string }
): [QueryConfig, QueryConfig] {
  const folderSort = sort.attribute === 'size' ? DEFAULT_SORT : sort
  return [
    buildDriveQuery({
      currentFolderId,
      type: 'directory',
      sortAttribute: folderSort.attribute,
      sortOrder: folderSort.order
    }),
    buildDriveQuery({
      currentFolderId,
      type: 'file',
      sortAttribute: sort.attribute,
      sortOrder: sort.order
    })
  ]
}

export const buildRecentQuery: QueryBuilder = () => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        updated_at: {
          $gt: null
        }
      })
      .partialIndex({
        type: 'file',
        trashed: false,
        dir_id: { $nin: [TRASH_DIR_ID] }
      })
      .indexFields(['updated_at'])
      .sortBy([{ updated_at: 'desc' }])
      .limitBy(50),
  options: {
    as: 'recent-view-query',
    fetchPolicy: defaultFetchPolicy
  }
})

// The range also matches siblings such as "/Settings 2": keep the result with
// isSettingsFolder. Trashed folders live under /.cozy_trash, out of the range.
export const buildSettingsFoldersQuery: QueryBuilder = () => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        path: { $gte: SETTINGS_DIR_PATH, $lte: `${SETTINGS_DIR_PATH}/\uffff` }
      })
      .partialIndex({ type: 'directory' })
      .indexFields(['path'])
      .limitBy(1000),
  options: {
    as: `io.cozy.files/directories${SETTINGS_DIR_PATH}`,
    fetchPolicy: defaultFetchPolicy
  }
})

// Realtime does not reach the files of shared drives, nor the recents written
// with an older activity: coming back to the view refetches them.
const RECENTS_CACHE_TIMEOUT = 10 * 1000

// The stack sorts by last activity and puts the file of each recent in
// `included`: an `include()` would fetch each file again.
export const buildPersonalRecentsQuery: QueryBuilder = () => ({
  definition: () => Q(DOCTYPE_FILES_RECENTS),
  options: {
    as: DOCTYPE_FILES_RECENTS,
    fetchPolicy: CozyClient.fetchPolicies.olderThan(RECENTS_CACHE_TIMEOUT),
    // The stack cursor ignores new activity: a refresh replaces the loaded
    // pages with the first one instead of merging into them.
    backgroundFetching: true
  }
})

export const buildLatestPersonalRecentsDefinition = (
  limit: number
): QueryDefinition => Q(DOCTYPE_FILES_RECENTS).limitBy(limit)

export const buildParentsByIdsQuery: QueryBuilder<string[]> = ids => ({
  definition: () => Q('io.cozy.files').getByIds(ids),
  options: {
    as: `parents-by-ids-${ids.join('')}`,
    fetchPolicy: defaultFetchPolicy
  }
})

interface buildSharingsQueryParams {
  ids: string[]
  enabled?: boolean
}

export const buildSharingsQuery: QueryBuilder<buildSharingsQueryParams> = ({
  ids,
  enabled = true
}) => ({
  definition: () =>
    Q('io.cozy.files')
      .getByIds(ids)
      .sortBy([{ type: 'asc' }, { name: 'asc' }]),
  options: {
    as: `sharings-by-ids-${ids.join('')}`,
    enabled,
    fetchPolicy: defaultFetchPolicy
  }
})

interface buildTrashQueryParams {
  currentFolderId: string
  sortAttribute: string
  sortOrder: string
  type: string
  limit?: number
}

export const buildTrashQuery: QueryBuilder<buildTrashQueryParams> = ({
  currentFolderId,
  sortAttribute,
  sortOrder,
  type,
  limit
}) => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        dir_id: currentFolderId,
        type,
        [sortAttribute]: { $gt: null }
      })
      .indexFields(['dir_id', 'type', sortAttribute])
      .sortBy([
        { dir_id: sortOrder },
        { type: sortOrder },
        { [sortAttribute]: sortOrder }
      ])
      .limitBy(limit ? limit : 100),
  options: {
    as: `trash-${formatFolderQueryId(
      type,
      currentFolderId,
      sortAttribute,
      sortOrder
    )}`,
    fetchPolicy: CozyClient.fetchPolicies.olderThan(
      DEFAULT_CACHE_TIMEOUT_QUERIES
    )
  }
})

interface buildSharedDriveQueryParams {
  currentFolderId: string
  type: string
  sortAttribute: string
  sortOrder: string
  driveId: string
  fileId: string
}

export const buildSharedDriveQuery: QueryBuilder<
  buildSharedDriveQueryParams
> = ({ currentFolderId, type, sortAttribute, sortOrder, driveId }) => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        dir_id: currentFolderId,
        driveId,
        type,
        [sortAttribute]: { $gt: null }
      })
      .indexFields(['dir_id', 'type', 'driveId', sortAttribute])
      .sortBy([
        { dir_id: sortOrder },
        { driveId: sortOrder },
        { type: sortOrder },
        { [sortAttribute]: sortOrder }
      ])
      .limitBy(100),
  options: {
    as: formatFolderQueryId(
      type,
      currentFolderId,
      sortAttribute,
      sortOrder,
      driveId
    ),
    fetchPolicy: defaultFetchPolicy
  }
})

export const buildMoveOrImportQuery: QueryBuilder<string> = dirId => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        dir_id: dirId,
        type: { $gt: null },
        name: { $gt: null }
      })
      .partialIndex({
        _id: {
          $nin: [TRASH_DIR_ID]
        }
      })
      .indexFields(['dir_id', 'type', 'name'])
      .sortBy([{ dir_id: 'asc' }, { type: 'asc' }, { name: 'asc' }])
      .limitBy(100),
  options: {
    as: `moveOrImport-${dirId}`,
    fetchPolicy: CozyClient.fetchPolicies.olderThan(
      DEFAULT_CACHE_TIMEOUT_QUERIES
    )
  }
})

export const buildFileOrFolderByIdQuery: QueryBuilder<string> = fileId => ({
  definition: () => Q('io.cozy.files').getById(fileId),
  options: {
    as: `io.cozy.files/${fileId}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true,
    enabled: !!fileId
  }
})

interface BuildSharedDriveFileOrFolderByIdQuery {
  fileId: string
  driveId: string
}

export const buildEffectiveRecipientsQuery: QueryBuilder<
  BuildSharedDriveFileOrFolderByIdQuery
> = ({ fileId, driveId }) => ({
  definition: () =>
    Q('io.cozy.sharings.recipients').effectiveRecipients(fileId, { driveId }),
  options: {
    as: `io.cozy.sharings.recipients/${driveId}/${fileId}`,
    fetchPolicy: () => true,
    backgroundFetching: false
  }
})

export const buildSharedDriveFileOrFolderByIdQuery: QueryBuilder<
  BuildSharedDriveFileOrFolderByIdQuery
> = ({ fileId, driveId }) => ({
  definition: () => Q('io.cozy.files').getById(fileId).sharingById(driveId),
  options: {
    as: `io.cozy.files/${driveId}/${fileId}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true,
    enabled: !!fileId && !!driveId
  }
})

// A member gets no realtime update of drive files in the store, so the
// history fetches the versions of a drive file each time it opens.
const fetchOnEachOpening = (): boolean => true

export const buildSharedDriveFileWithVersionsQuery: QueryBuilder<
  BuildSharedDriveFileOrFolderByIdQuery
> = ({ fileId, driveId }) => ({
  definition: () => Q('io.cozy.files').getById(fileId).sharingById(driveId),
  options: {
    as: `io.cozy.files/${driveId}/${fileId}/versions`,
    fetchPolicy: fetchOnEachOpening,
    // The history reports a failure from the query state.
    onError: (): null => null,
    singleDocData: true,
    enabled: !!fileId && !!driveId
  }
})

// this query should use `getById` instead of `where` as `buildFileOrFolderByIdQuery` does.
// But in this case, due to a stack limitation, the `file.path` is not returned.
// As we need the `file.path` we do this trick until the stack is updated
export const buildFileWhereByIdQuery: QueryBuilder<string> = fileId => ({
  definition: () =>
    Q('io.cozy.files').where({ _id: fileId }).indexFields(['_id']).limitBy(1),
  options: {
    as: `io.cozy.files/whereById/${fileId}`,
    fetchPolicy: defaultFetchPolicy,
    enabled: !!fileId
  }
})

export const buildAppsQuery: QueryBuilder = () => ({
  definition: () => Q('io.cozy.apps'),
  options: {
    as: `io.cozy.apps`,
    fetchPolicy: defaultFetchPolicy
  }
})

export const buildAssistantsQuery: QueryBuilder = () => ({
  definition: () => Q(DOCTYPE_AI_CHAT_ASSISTANTS),
  options: {
    as: DOCTYPE_AI_CHAT_ASSISTANTS,
    fetchPolicy: defaultFetchPolicy,
    enabled: !!flag('cozy.assistant.enabled')
  }
})

export const buildSettingsByIdQuery: QueryBuilder<string> = id => ({
  definition: () => Q('io.cozy.settings').getById(id),
  options: {
    as: `io.cozy.settings/${id}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true
  }
})

export const buildAlbumByIdQuery: QueryBuilder<string> = id => ({
  definition: () => Q(DOCTYPE_ALBUMS).getById(id),
  options: {
    as: `io.cozy.photos.albums/${id}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true
  }
})

export const buildFolderByPathQuery: QueryBuilder<string> = path => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        type: 'directory',
        path
      })
      .indexFields(['type', 'path']),
  options: {
    as: `io.cozy.files/path${path}`,
    fetchPolicy: defaultFetchPolicy
  }
})

interface buildNextcloudFolderQueryParams {
  sourceAccount?: string
  path?: string
}

export const buildNextcloudFolderQuery: QueryBuilder<
  buildNextcloudFolderQueryParams
> = ({ sourceAccount, path }) => ({
  definition: () =>
    Q('io.cozy.remote.nextcloud.files')
      .where({
        'cozyMetadata.sourceAccount': sourceAccount,
        parentPath: path
      })
      .indexFields(['cozyMetadata.sourceAccount', 'parentPath']),
  options: {
    as: `io.cozy.remote.nextcloud.files/sourceAccount/${
      sourceAccount ?? 'unknown'
    }/path${path}`,
    fetchPolicy: defaultFetchPolicy,
    enabled: !!sourceAccount && !!path
  }
})

interface buildNextcloudShortcutQueryParams {
  sourceAccount: string
}

export const buildNextcloudShortcutQuery: QueryBuilder<
  buildNextcloudShortcutQueryParams
> = ({ sourceAccount }) => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        'cozyMetadata.sourceAccount': sourceAccount
      })
      .partialIndex({
        'cozyMetadata.createdByApp': 'nextcloud'
      })
      .indexFields(['cozyMetadata.sourceAccount'])
      .limitBy(1),
  options: {
    as: `io.cozy.files/createdByApp/nextcloud/sourceAccount/${sourceAccount}`,
    fetchPolicy: defaultFetchPolicy,
    enabled: !!sourceAccount,
    singleDocData: true
  }
})

interface buildFavoritesQueryParams {
  sortAttribute: string
  sortOrder: string
}

export const buildFavoritesQuery: QueryBuilder<buildFavoritesQueryParams> = ({
  sortAttribute,
  sortOrder
}) => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        [sortAttribute]: { $gt: null }
      })
      .partialIndex({
        'cozyMetadata.favorite': true,
        path: {
          // \x2F is a slash: cozy-client puts this filter in the index name, where CouchDB refuses a slash
          $or: [
            { $exists: false },
            { $regex: '^(?!\\x2F\\.cozy_trash(\\x2F|$))' }
          ]
        },
        trashed: { $or: [{ $exists: false }, { $eq: false }] },
        driveId: { $exists: false }
      })
      .indexFields([sortAttribute])
      .sortBy([{ [sortAttribute]: sortOrder }]),
  options: {
    as: 'io.cozy.files/metadata.favorite/true',
    fetchPolicy: defaultFetchPolicy
  }
})

export const buildExternalDrivesQuery: QueryBuilder<
  buildFavoritesQueryParams
> = ({ sortAttribute, sortOrder }) => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        [sortAttribute]: { $gt: null }
      })
      .partialIndex({
        'cozyMetadata.createdByApp': 'nextcloud'
      })
      .indexFields([sortAttribute])
      .sortBy([{ [sortAttribute]: sortOrder }]),
  options: {
    as: 'io.cozy.files/metadata.createdByApp/nextcloud',
    fetchPolicy: defaultFetchPolicy
  }
})

export const buildDownloadsFolderQuery: QueryBuilder = () => ({
  definition: () =>
    Q('io.cozy.files')
      .where({
        dir_id: ROOT_DIR_ID,
        type: 'directory',
        referenced_by: {
          $elemMatch: { type: DOCTYPE_APPS, id: DOWNLOADS_FOLDER_ID }
        }
      })
      .indexFields(['dir_id', 'type']),
  options: {
    as: `io.cozy.files/referenced_by/${DOWNLOADS_FOLDER_ID}`,
    fetchPolicy: defaultFetchPolicy
  }
})

interface buildMagicFolderQueryParams {
  id: string
  enabled?: boolean
}

export const buildMagicFolderQuery: QueryBuilder<
  buildMagicFolderQueryParams
> = ({ id, enabled = false }) => ({
  definition: () => Q('io.cozy.files').getById(id),
  options: {
    as: 'io.cozy.files/' + id,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: false,
    enabled
  }
})

interface buildNextcloudTrashFolderQueryParams {
  sourceAccount?: string
  path?: string
}

export const buildNextcloudTrashFolderQuery: QueryBuilder<
  buildNextcloudTrashFolderQueryParams
> = ({ sourceAccount, path }) => ({
  definition: () =>
    Q('io.cozy.remote.nextcloud.files')
      .where({
        'cozyMetadata.sourceAccount': sourceAccount,
        parentPath: path,
        trashed: true
      })
      .indexFields(['cozyMetadata.sourceAccount', 'parentPath', 'trashed']),
  options: {
    as: `io.cozy.remote.nextcloud.files/sourceAccount/${
      sourceAccount ?? 'unknown'
    }/path${path}/trashed`,
    fetchPolicy: defaultFetchPolicy,
    enabled: !!sourceAccount && !!path
  }
})

export const getAppSettingQuery: QueryConfig = {
  definition: () => Q(DOCTYPE_FILES_SETTINGS),
  options: {
    as: DOCTYPE_FILES_SETTINGS
  }
}

interface buildSharedDriveFolderQueryParams {
  driveId: string
  folderId: string
}

interface buildSharedDriveIdQueryParams {
  driveId: string
}

export const buildSharedDriveFolderQuery: QueryBuilder<
  buildSharedDriveFolderQueryParams
> = ({ driveId, folderId }) => ({
  definition: () => Q('io.cozy.files').getById(folderId).sharingById(driveId),
  options: {
    as: `io.cozy.files/driveId/${driveId}/folderId/${folderId}`,
    // fetchPolicy: defaultFetchPolicy, // FIXME we do not use cache here to get the "included" part of the result of the query
    // see https://github.com/cozy/cozy-client/issues/1620
    enabled: !!driveId && !!folderId,
    singleDocData: true
  }
})

export const buildSharedDriveIdQuery: QueryBuilder<
  buildSharedDriveIdQueryParams
> = ({ driveId }) => ({
  definition: () => Q('io.cozy.sharings').getById(driveId),
  options: {
    as: `io.cozy.sharings/driveId/${driveId}`,
    fetchPolicy: defaultFetchPolicy,
    singleDocData: true,
    enabled: !!driveId
  }
})

export const buildRunningMigrationQuery: QueryBuilder = () => ({
  definition: () =>
    Q(NEXTCLOUD_MIGRATIONS_DOCTYPE)
      .where({ status: 'running' })
      .indexFields(['status', 'cozyMetadata.createdAt'])
      .sortBy([{ status: 'desc' }, { 'cozyMetadata.createdAt': 'desc' }])
      .limitBy(1),
  options: { as: `${NEXTCLOUD_MIGRATIONS_DOCTYPE}/running` }
})

export const buildFileVersionsQuery: QueryBuilder<string> = fileId => ({
  definition: () =>
    Q(DOCTYPE_FILES_VERSIONS)
      .where({
        relationships: { file: { data: { _id: fileId } } },
        updated_at: { $gt: null }
      })
      .sortBy([
        { 'relationships.file.data._id': 'desc' },
        { updated_at: 'desc' }
      ])
      .indexFields(['relationships.file.data._id', 'updated_at']),
  options: {
    as: `${DOCTYPE_FILES_VERSIONS}/file/${fileId}`,
    enabled: !!fileId
  }
})
