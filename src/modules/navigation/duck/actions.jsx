import React from 'react'

import { isDirectory } from 'cozy-client/dist/models/file'
import { resetQuery as resetQueryAction } from 'cozy-client/dist/store'
import flag from 'cozy-flags'

import {
  ROOT_DIR_ID,
  TRASH_DIR_ID,
  FILES_FETCH_LIMIT,
  MAX_PAYLOAD_SIZE_IN_GB,
  MAX_UPLOAD_FILE_COUNT
} from '@/constants/config'
import { getEntriesTypeTranslated } from '@/lib/entries'
import { lazyComponent } from '@/lib/lazyComponent'
import logger from '@/lib/logger'
import { showModal } from '@/lib/react-cozy-helpers'
import { getFolderContent, getFolderContentQueries } from '@/modules/selectors'
import {
  addToUploadQueue,
  createUploadBatchId,
  extractFilesEntries,
  retryUploadConflicts,
  setUploadConflictStrategy,
  uploadConflictStrategies
} from '@/modules/upload'
import UploadConflictDialog from '@/modules/upload/UploadConflictDialog'
import UploadLimitDialog from '@/modules/upload/UploadLimitDialog'
import { hasPreflightUploadConflicts } from '@/modules/upload/preflightConflicts'

// Only shown once an upload exceeds the quota; its markdown renderer is heavy
const QuotaPaywall = lazyComponent(() => import('cozy-ui-plus/dist/Paywall'), {
  name: 'QuotaPaywall'
})

export const SORT_FOLDER = 'SORT_FOLDER'
export const OPERATION_REDIRECTED = 'navigation/OPERATION_REDIRECTED'

const HTTP_CODE_CONFLICT = 409

export const operationRedirected = () => ({ type: OPERATION_REDIRECTED })

export const sortFolder = (folderId, sortAttribute, sortOrder = 'asc') => {
  return {
    type: SORT_FOLDER,
    folderId,
    sortAttribute,
    sortOrder
  }
}

/**
 * Reset folder queries so the server re-sends proper paginated data.
 * Works around cozy-client's sortAndLimitDocsIds capping realtime-added
 * documents to `limit * fetchedPagesCount`, which hides files beyond
 * the first page and leaves hasMore stale.
 */
const refetchFolderQueries = async (client, folderId) => {
  try {
    const storeState = client.store.getState()
    const matchingQueries = getFolderContentQueries(storeState, folderId)

    await Promise.all(
      matchingQueries.map(async queryState => {
        if (!queryState?.definition) return
        // Clear stale pagination state then fetch every page
        client.dispatch(resetQueryAction(queryState.id))
        await client.queryAll(queryState.definition, { as: queryState.id })
      })
    )
  } catch (error) {
    logger.error('Failed to refetch folder queries after upload:', error)
  }
}

/**
 * Upload files to the given directory
 * @param {Array} files - The list of File objects to upload
 * @param {string} dirId - The id of the directory in which we upload the files
 * @param {Object} sharingState - The sharing context (provided by SharingContext.Provider)
 * @param {function} fileUploadedCallback - A callback called when a file is uploaded
 * @param {Object} options - An object containing the following properties:
 *   - client - The cozy-client instance
 *   - showAlert - A function to show an alert
 *   - t - A translation function
 * @param {string|undefined} driveId - The id of the drive in which we upload the files
 * @param {function|undefined} addItems - Callback to add newly uploaded items to the context.
 */
export const uploadFiles =
  (
    files,
    dirId,
    sharingState,
    fileUploadedCallback = () => null,
    { client, showAlert, t },
    driveId,
    addItems
  ) =>
  async dispatch => {
    let targetDirId = dirId
    let navigateAfterUpload = false

    if (dirId === null || dirId === undefined || dirId === TRASH_DIR_ID) {
      targetDirId = ROOT_DIR_ID
      navigateAfterUpload = true
    }

    const maxFileCount =
      flag('drive.max-upload-file-count') ?? MAX_UPLOAD_FILE_COUNT

    // Extract entries synchronously before browser clears dataTransfer
    const entries = extractFilesEntries(files)
    const openedUploadConflictBatchIds = new Set()

    const enqueueUpload = preflightConflictStrategy => {
      const uploadBatchId = preflightConflictStrategy
        ? createUploadBatchId()
        : undefined

      if (preflightConflictStrategy) {
        dispatch(
          setUploadConflictStrategy(uploadBatchId, preflightConflictStrategy)
        )
      }

      return dispatch(
        addToUploadQueue(
          entries,
          targetDirId,
          sharingState,
          fileUploadedCallback,
          queueCompletedCallback,
          {
            client,
            maxFileCount,
            onLimitExceeded: () =>
              dispatch(
                showModal(<UploadLimitDialog maxFileCount={maxFileCount} />)
              ),
            onUploadConflict,
            uploadBatchId
          },
          driveId,
          addItems
        )
      )
    }

    try {
      const shouldOpenUploadConflictModal = await hasPreflightUploadConflicts({
        client,
        entries,
        folderId: targetDirId,
        driveId
      })

      if (shouldOpenUploadConflictModal) {
        dispatch(
          showModal(
            <UploadConflictDialog
              onCancel={() => {}}
              onConfirm={enqueueUpload}
            />
          )
        )
        return
      }
    } catch (error) {
      logger.error('Upload preflight conflict scan failed', error)
    }

    enqueueUpload()

    function queueCompletedCallback({
      createdItems,
      quotas,
      conflicts,
      networkErrors,
      errors,
      unreadableErrors,
      updatedItems,
      fileTooLargeErrors
    }) {
      dispatch(
        uploadQueueProcessed(
          createdItems,
          quotas,
          conflicts,
          networkErrors,
          errors,
          unreadableErrors,
          updatedItems,
          showAlert,
          t,
          fileTooLargeErrors,
          navigateAfterUpload,
          addItems
        )
      )
      if (createdItems.length + updatedItems.length >= FILES_FETCH_LIMIT) {
        refetchFolderQueries(client, targetDirId)
      }
    }

    function applyUploadConflictStrategy(uploadBatchId, strategy) {
      dispatch(
        retryUploadConflicts(
          uploadBatchId,
          strategy,
          fileUploadedCallback,
          queueCompletedCallback,
          targetDirId,
          sharingState,
          { client },
          driveId,
          addItems
        )
      )
    }

    function onUploadConflict({ uploadBatchId }) {
      if (!uploadBatchId || openedUploadConflictBatchIds.has(uploadBatchId))
        return
      openedUploadConflictBatchIds.add(uploadBatchId)

      dispatch(
        showModal(
          <UploadConflictDialog
            onCancel={() =>
              applyUploadConflictStrategy(
                uploadBatchId,
                uploadConflictStrategies.CANCEL
              )
            }
            onConfirm={strategy =>
              applyUploadConflictStrategy(uploadBatchId, strategy)
            }
          />
        )
      )
    }
  }

const uploadQueueProcessed =
  (
    created,
    quotas,
    conflicts,
    networkErrors,
    errors,
    unreadableErrors,
    updated,
    showAlert,
    t,
    fileTooLargeErrors,
    navigateAfterUpload,
    addItems
  ) =>
  dispatch => {
    const namesOf = arr => arr.map(f => f.name)
    const errorDetailsOf = arr =>
      arr.map(f => ({ name: f.name, status: f.status, message: f.message }))

    const safeAddItems = typeof addItems === 'function' ? addItems : () => {}
    const conflictCount = conflicts.length
    const createdCount = created.length
    const updatedCount = updated.length
    const type = getEntriesTypeTranslated(t, [
      ...created,
      ...updated,
      ...conflicts
    ])

    const successfulUploads = [...created, ...updated]
    if (successfulUploads.length > 0) {
      safeAddItems(successfulUploads)
    }

    logger.debug('uploadQueueProcessed called with:', {
      created: namesOf(created),
      updated: namesOf(updated),
      quotas: namesOf(quotas),
      conflicts: namesOf(conflicts),
      networkErrors: namesOf(networkErrors),
      errors: errorDetailsOf(errors),
      unreadableErrors: namesOf(unreadableErrors),
      fileTooLargeErrors: namesOf(fileTooLargeErrors),
      navigateAfterUpload
    })

    if (quotas.length > 0) {
      logger.warn('Upload module triggers a quota alert:', namesOf(quotas))
      dispatch(
        showModal(<QuotaPaywall isIapEnabled={flag('flagship.iap.enabled')} />)
      )
    } else if (networkErrors.length > 0) {
      logger.warn(
        'Upload module triggers a network error:',
        namesOf(networkErrors)
      )
      showAlert({
        message: t('upload.alert.network'),
        severity: 'error',
        duration: null,
        noClickAway: true
      })
    } else if (unreadableErrors.length > 0) {
      logger.warn(
        'Upload module triggers an unreadable files error:',
        namesOf(unreadableErrors)
      )
      showAlert({
        message: t('upload.alert.unreadable_files'),
        severity: 'error',
        duration: null,
        noClickAway: true
      })
    } else if (errors.length > 0) {
      logger.error('Upload module triggers an error:', errorDetailsOf(errors))
      showAlert({
        message: t('upload.alert.errors', { type }),
        severity: 'error',
        duration: null,
        noClickAway: true
      })
    } else if (updatedCount > 0 && createdCount > 0 && conflictCount > 0) {
      showAlert({
        message: t('upload.alert.success_updated_conflicts', {
          smart_count: createdCount,
          updatedCount,
          conflictCount,
          type
        }),
        severity: 'success'
      })
    } else if (updatedCount > 0 && createdCount > 0) {
      showAlert({
        message: t('upload.alert.success_updated', {
          smart_count: createdCount,
          updatedCount,
          type
        }),
        severity: 'success'
      })
    } else if (updatedCount > 0 && conflictCount > 0) {
      showAlert({
        message: t('upload.alert.updated_conflicts', {
          smart_count: updatedCount,
          conflictCount,
          type
        }),
        severity: 'success'
      })
    } else if (conflictCount > 0) {
      showAlert({
        message: t('upload.alert.success_conflicts', {
          smart_count: createdCount,
          conflictNumber: conflictCount,
          type
        }),
        severity: 'secondary'
      })
    } else if (updatedCount > 0 && createdCount === 0) {
      showAlert({
        message: t('upload.alert.updated', {
          smart_count: updatedCount,
          type
        }),
        severity: 'success'
      })
    } else if (fileTooLargeErrors.length > 0) {
      showAlert({
        message: t('upload.alert.fileTooLargeErrors', {
          max_size_value: MAX_PAYLOAD_SIZE_IN_GB
        }),
        severity: 'error',
        duration: null,
        noClickAway: true
      })
    } else {
      showAlert({
        message: t('upload.alert.success', {
          smart_count: createdCount,
          type
        }),
        severity: 'success'
      })
    }

    const hasSuccessfulUploads = created.length > 0 || updated.length > 0

    if (navigateAfterUpload && hasSuccessfulUploads) {
      logger.debug('Dispatching operationRedirected for upload.')
      dispatch(operationRedirected())
    } else {
      logger.debug('Not dispatching operationRedirected for upload.', {
        navigateAfterUpload,
        hasSuccessfulUploads
      })
    }
  }

/**
 * Given a folderId, checks the current known state to return if
 * a folder with the same name exist in the given folderId.
 *
 * The local state can be incomplete so this can return false
 * negatives.
 */
const doesFolderExistByName = (state, parentFolderId, name) => {
  const filesInCurrentView = getFolderContent(state, parentFolderId) || [] // TODO in the public view we don't use a query, so getFolderContent returns null. We could look inside the cozy-client store with a predicate to find folders with a matching dir_id.

  const existingFolder = filesInCurrentView.find(f => {
    return isDirectory(f) && f.name === name
  })

  return Boolean(existingFolder)
}

/**
 * Creates a folder in the current view
 */
export const createFolder = (
  client,
  name,
  currentFolderId,
  { showAlert, t } = {},
  driveId,
  addItems = () => {}
) => {
  const safeAddItems = typeof addItems === 'function' ? addItems : () => {}
  const notifyError = message => {
    if (typeof showAlert === 'function') {
      showAlert({ message, severity: 'error' })
    }
  }
  return async (dispatch, getState) => {
    const state = getState()
    let targetFolderId = currentFolderId
    let navigateAfterCreate = false

    if (
      currentFolderId === null ||
      currentFolderId === undefined ||
      currentFolderId === TRASH_DIR_ID
    ) {
      targetFolderId = ROOT_DIR_ID
      navigateAfterCreate = true
    }

    const existingFolder = doesFolderExistByName(state, targetFolderId, name)

    if (existingFolder) {
      notifyError(t('alert.folder_name', { folderName: name }))
      throw new Error('alert.folder_name')
    }

    try {
      const { data: createdFolder } = await client.create(
        'io.cozy.files',
        { type: 'directory', name, dirId: targetFolderId },
        null,
        { driveId: driveId ?? null, forceLink: 'stack' }
      )

      if (createdFolder) {
        safeAddItems([createdFolder])
      }

      if (navigateAfterCreate && createdFolder) {
        dispatch(operationRedirected())
      }
    } catch (err) {
      if (err.response && err.response.status === HTTP_CODE_CONFLICT) {
        notifyError(t('alert.folder_name', { folderName: name }))
      } else {
        notifyError(t('alert.folder_generic'))
      }
      throw err
    }
  }
}
