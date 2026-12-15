import { fetchPolicies } from 'cozy-client'
import {
  isFile,
  copy,
  move,
  moveRelateToSharedDrive
} from 'cozy-client/dist/models/file'

import { resolveNameConflictsForCut } from './utils'

import { ROOT_DIR_ID, NEXTCLOUD_FILE_ID } from '@/constants/config'
import { DOCTYPE_FILES } from '@/lib/doctypes'
import logger from '@/lib/logger'
import { joinPath } from '@/lib/path'
import { hasOneOfEntriesShared } from '@/modules/move/helpers'
import { computeNextcloudFolderQueryId } from '@/modules/nextcloud/helpers'
import { buildFolderByPathQuery, buildSharedDriveIdQuery } from '@/queries'

/**
 * Executes move or copy operations for shared drive files/folders.
 * Handles the specific API calls required for shared drive operations.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} entry - The file or folder to move/copy
 * @param {import('@/components/FolderPicker/types').File} destDirectory - The destination directory
 * @param {string} operation - The operation type ('move' or 'copy')
 * @returns {Promise<Object>} The result of the shared drive operation
 */
const executeSharedDriveMoveOrCopy = async (
  client,
  entry,
  destDirectory,
  operation
) => {
  return await moveRelateToSharedDrive(
    client,
    {
      instance: await getDriveInstance(client, entry),
      file_id: isFile(entry) ? entry._id : '',
      dir_id: !isFile(entry) ? entry._id : '',
      sharing_id: entry.driveId
    },
    {
      instance: await getDriveInstance(client, destDirectory),
      sharing_id: destDirectory.driveId,
      dir_id: destDirectory._id
    },
    operation === 'copy'
  )
}

/**
 * Returns the URL of the instance hosting the shared drive of a file or folder,
 * or an empty string for the personal drive.
 * The root folder of a shared drive does not always carry
 * cozyMetadata.createdOn, so the owner of the sharing is used instead.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} doc - The file or folder
 * @returns {Promise<string>} The hosting instance URL
 */
const getDriveInstance = async (client, doc) => {
  if (!doc.driveId) return ''
  if (doc.cozyMetadata?.createdOn) return doc.cozyMetadata.createdOn

  const query = buildSharedDriveIdQuery({ driveId: doc.driveId })
  const { data } = await client.fetchQueryAndGetFromState({
    definition: query.definition(),
    options: query.options
  })
  return data?.members?.find(member => member.status === 'owner')?.instance
}

/**
 * Makes the lookup that adds the drive context to a file or folder inside a
 * shared drive the user owns. My Drive omits driveId there, but crossing the
 * drive boundary requires the shared-drive move API. The lookup remembers the
 * folders it fetched: make one per move operation.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {Object} sharingContext - The cozy-sharing context
 * @returns {(item: import('@/components/FolderPicker/types').File, path: string) => Promise<import('@/components/FolderPicker/types').File>} Returns the item, with driveId when the path is in an owned drive
 */
export const makeOwnedDriveLookup = (client, sharingContext) => {
  const folders = new Map()
  const fetchFolder = path => {
    if (!folders.has(path)) {
      const folder = fetchFolderByPath(client, path).catch(error => {
        folders.delete(path)
        throw error
      })
      folders.set(path, folder)
    }
    return folders.get(path)
  }

  const findOwnedDrive = async (item, path) => {
    // A plain share can sit inside a drive: try the deepest shared folder first
    const sharedAncestors = (sharingContext?.sharedPaths ?? [])
      .filter(sharedPath => path.startsWith(`${sharedPath}/`))
      .sort((a, b) => b.length - a.length)
    for (const sharedPath of sharedAncestors) {
      const root =
        sharedPath === item.path ? item : await fetchFolder(sharedPath)
      const sharing = root && sharingContext.getSharingForSelf(root._id)
      if (sharing?.attributes?.drive && sharing.attributes.owner) return sharing
    }
    return null
  }

  return async (item, path) => {
    // The path of a Nextcloud item can match the one of a local folder
    if (item.driveId || !path || isNextcloudItem(item)) return item
    const sharing = await findOwnedDrive(item, path)
    if (!sharing) return item
    return {
      ...item,
      driveId: sharing.id,
      cozyMetadata: {
        ...item.cozyMetadata,
        createdOn: client.getStackClient().uri
      }
    }
  }
}

/**
 * Tells whether a move stays in the same shared drive the user owns, with the
 * lookup the move itself uses. A failed lookup counts as a change of drive, so
 * that the user is asked.
 *
 * @param {Function} findOwnedDrive - A lookup of makeOwnedDriveLookup
 * @param {import('@/components/FolderPicker/types').File} file - The moved file
 * @param {import('@/components/FolderPicker/types').File} targetFolder - The destination folder
 * @returns {Promise<boolean>}
 */
export const isSameOwnedDrive = async (findOwnedDrive, file, targetFolder) => {
  try {
    const [source, destination] = await Promise.all([
      findOwnedDrive(file, file.path),
      findOwnedDrive(targetFolder, joinPath(targetFolder.path, file.name))
    ])
    return source.driveId === destination.driveId
  } catch (error) {
    logger.error('Failed to look up the shared drives of a move:', error)
    return false
  }
}

class MoveCancelledError extends Error {
  constructor() {
    super('Move cancelled by user')
  }
}

const isNextcloudItem = item => item._type === NEXTCLOUD_FILE_ID

const fetchFolderByPath = async (client, path) => {
  const query = buildFolderByPathQuery(path)
  const result = await client.fetchQueryAndGetFromState({
    definition: query.definition(),
    options: {
      ...query.options,
      fetchPolicy: fetchPolicies.olderThan(0)
    }
  })
  return result.data?.[0] ?? null
}

/**
 * Executes a move operation for files or folders.
 * Automatically detects if it's a shared drive operation and uses the appropriate API.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} entry - The file or folder to move
 * @param {import('@/components/FolderPicker/types').File} destDirectory - The destination directory
 * @param {Object} [options={}] - Additional options
 * @param {boolean} [options.force=false] - Whether to replace an item of the same name. A move that involves a shared drive keeps both instead: the stack renames the moved one
 * @param {Function} [options.findOwnedDrive] - A lookup of makeOwnedDriveLookup, to detect the shared drives the user owns
 * @returns {Promise<Object>} The result of the move operation
 */
export const executeMove = async (
  client,
  entry,
  destDirectory,
  { force = false, findOwnedDrive = null } = {}
) => {
  if (!isNextcloudItem(entry) && !isNextcloudItem(destDirectory)) {
    const source = findOwnedDrive
      ? await findOwnedDrive(entry, entry.path)
      : entry
    const destination =
      findOwnedDrive && destDirectory.path
        ? await findOwnedDrive(
            destDirectory,
            joinPath(destDirectory.path, entry.name)
          )
        : destDirectory
    if (source.driveId || destination.driveId) {
      return await executeSharedDriveMoveOrCopy(client, source, destination)
    }
  }
  return await move(client, entry, destDirectory, {
    force
  })
}

/**
 * Executes a copy operation for a file.
 * A copy from or to a shared drive goes through the move API of the shared
 * drives, which checks the access to each side.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} entry - The file to copy
 * @param {import('@/components/FolderPicker/types').File} destDirectory - The destination directory
 * @returns {Promise<Object>} The result of the copy operation
 */
export const executeCopy = async (client, entry, destDirectory) => {
  if (entry.driveId || destDirectory?.driveId) {
    return await executeSharedDriveMoveOrCopy(
      client,
      entry,
      destDirectory,
      'copy'
    )
  }
  return await copy(client, entry, destDirectory)
}

const findFileToConfirm = async (
  files,
  targetFolder,
  sharingContext,
  findOwnedDrive
) => {
  for (const file of files) {
    if (
      await getMoveValidationType(
        file,
        targetFolder,
        sharingContext,
        findOwnedDrive
      )
    )
      return file
  }
  return null
}

/**
 * Handles paste operations (copy or cut) for multiple files/folders.
 * Processes each file individually and handles validation, conflicts, and sharing permissions.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {Array<import('@/components/FolderPicker/types').File>} files - Array of files/folders to paste
 * @param {string | null} operation - The paste operation ('copy' or 'cut')
 * @param {import('@/components/FolderPicker/types').File} targetFolder - The target folder for the paste operation
 * @param {Object} [options={}] - Additional options
 * @param {Function} [options.showAlert] - Function to show user alerts
 * @param {Function} [options.t] - Translation function
 * @param {unknown} [options.sharingContext] - Sharing context for validation
 * @param {Function} [options.showMoveValidationModal] - Function to show move validation modals
 * @param {boolean} [options.isPublic] - Whether the target folder is in public view
 * @returns {Promise<Array<{ success: boolean; file: import('@/components/FolderPicker/types').File; error?: Error; operation: string }>>} Array of operation results with success/failure status
 */
export const handlePasteOperation = async (
  client,
  files,
  operation,
  targetFolder,
  options = {}
) => {
  const { showAlert, t, sharingContext, isPublic } = options
  const results = []

  // For cut operations, resolve name conflicts first
  let processedFiles = files
  if (operation === 'cut') {
    processedFiles = await resolveNameConflictsForCut(
      client,
      files,
      targetFolder,
      isPublic
    )
  }

  const isCopyOperation = operation === 'copy'
  const isCutOperation = operation === 'cut'

  let hasValidatedMove = false
  const findOwnedDrive = makeOwnedDriveLookup(client, sharingContext)

  // One confirmation covers all the files: ask it before moving any of them
  if (isCutOperation && options.showMoveValidationModal) {
    const fileToConfirm = await findFileToConfirm(
      processedFiles,
      targetFolder,
      sharingContext,
      findOwnedDrive
    )
    if (fileToConfirm) {
      processedFiles = [
        fileToConfirm,
        ...processedFiles.filter(file => file !== fileToConfirm)
      ]
    }
  }

  for (const file of processedFiles) {
    try {
      if (isCopyOperation) {
        if (!isFile(file)) continue

        const result = await handleDuplicateWithValidation(
          client,
          file,
          targetFolder,
          { showAlert, t }
        )
        results.push({ success: true, file: result, operation: 'copy' })
      } else if (isCutOperation) {
        const shouldValidateMove = !hasValidatedMove
        if (shouldValidateMove) {
          hasValidatedMove = true
        }

        const result = await handleMoveWithValidation(
          client,
          file,
          targetFolder,
          {
            sharingContext: shouldValidateMove ? sharingContext : null,
            findOwnedDrive,
            showMoveValidationModal: shouldValidateMove
              ? options.showMoveValidationModal
              : null
          }
        )
        results.push({ success: true, file: result, operation: 'move' })
      }
    } catch (error) {
      if (error instanceof MoveCancelledError) {
        // One confirmation covers all the files
        const cancelledFiles = processedFiles.slice(results.length)
        return [
          ...results,
          ...cancelledFiles.map(cancelledFile => ({
            success: false,
            file: cancelledFile,
            error,
            operation
          }))
        ]
      }
      results.push({ success: false, file, error, operation })
    }
  }

  return results
}

/**
 * Handles file duplication (copy operation) with validation and user feedback.
 * Shows success alerts and handles Nextcloud query refreshing.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} file - The file to duplicate
 * @param {import('@/components/FolderPicker/types').File} targetFolder - The target folder for duplication
 * @param {Object} [options={}] - Additional options
 * @param {Function} [options.showAlert] - Function to show user alerts
 * @param {Function} [options.t] - Translation function
 * @returns {Promise<Object>} The duplicated file object
 */
const handleDuplicateWithValidation = async (
  client,
  file,
  targetFolder,
  options = {}
) => {
  const { showAlert, t } = options

  const result = await executeCopy(client, file, targetFolder)

  const isCopyingInsideNextcloud = targetFolder._type === NEXTCLOUD_FILE_ID
  if (isCopyingInsideNextcloud) {
    refreshNextcloudQueries(client, targetFolder)
  }

  if (showAlert && t) {
    showAlert({
      message: t('DuplicateModal.success', {
        smart_count: 1,
        fileName: file.name,
        destinationName:
          targetFolder._id === ROOT_DIR_ID
            ? t('breadcrumb.title_drive')
            : targetFolder.name
      }),
      severity: 'success'
    })
  }

  return result
}

/**
 * Creates a promisified move operation with user confirmation modal.
 *
 * @param {Function} showMoveValidationModal - Function to show validation modal
 * @param {string} modalType - Type of modal to show
 * @param {import('@/components/FolderPicker/types').File} file - File to move
 * @param {import('@/components/FolderPicker/types').File} targetFolder - Target folder
 * @param {CozyClient} client - Cozy client instance
 * @param {Function} findOwnedDrive - Lookup of the shared drives the user owns
 * @returns {Promise<Object>} Promise that resolves with move result
 */
const createMoveWithConfirmation = (
  showMoveValidationModal,
  modalType,
  file,
  targetFolder,
  client,
  findOwnedDrive
) => {
  return new Promise((resolve, reject) => {
    let isConfirmed = false
    const executeConfirmedMove = async () => {
      isConfirmed = true
      try {
        const result = await executeMove(client, file, targetFolder, {
          force: true,
          findOwnedDrive
        })
        resolve(result)
      } catch (error) {
        reject(error)
      }
    }

    // Escape can close the confirmation while the confirmed move runs
    const cancelMove = () => {
      if (!isConfirmed) reject(new MoveCancelledError())
    }

    showMoveValidationModal(
      modalType,
      file,
      targetFolder,
      executeConfirmedMove,
      cancelMove
    )
  })
}

/**
 * Determines the sharing context for a file and target folder.
 *
 * @param {import('@/components/FolderPicker/types').File} file - File to analyze
 * @param {import('@/components/FolderPicker/types').File} targetFolder - Target folder
 * @param {Object} sharingContext - Sharing context with helper functions
 * @param {boolean} sameOwnedDrive - Whether both sides are in the same shared drive the user owns
 * @returns {Object} Sharing analysis result
 */
const analyzeSharingContext = (
  file,
  targetFolder,
  sharingContext,
  sameOwnedDrive
) => {
  const { getSharedParentPath, hasSharedParent, byDocId } = sharingContext

  const sharedParentPath = file.path ? getSharedParentPath(file.path) : ''
  const targetPath = joinPath(targetFolder.path, file.name)

  const areMovedFilesShared = hasOneOfEntriesShared([file], byDocId)
  const isOriginParentShared =
    hasSharedParent(file.path || '') || !!file.driveId
  const isTargetShared =
    hasSharedParent(targetPath || '') ||
    (!!targetFolder.driveId && targetFolder.driveId !== file.driveId)
  const isInsideSameSharedFolder =
    (!file.driveId &&
      !targetFolder.driveId &&
      sharedParentPath &&
      sameOwnedDrive &&
      targetPath.startsWith(joinPath(sharedParentPath, ''))) ||
    (!!file.driveId &&
      !!targetFolder.driveId &&
      file.driveId === targetFolder.driveId)

  return {
    areMovedFilesShared,
    isOriginParentShared,
    isTargetShared,
    isInsideSameSharedFolder
  }
}

/**
 * Returns the confirmation a move needs because of its sharings, if any.
 *
 * @param {import('@/components/FolderPicker/types').File} file - File to move
 * @param {import('@/components/FolderPicker/types').File} targetFolder - Target folder
 * @param {Object} [sharingContext] - Sharing context
 * @param {Function} findOwnedDrive - Lookup of the shared drives the user owns
 * @returns {Promise<'moveOutside'|'moveInside'|'moveSharedInside'|null>} The modal type
 */
const getMoveValidationType = async (
  file,
  targetFolder,
  sharingContext,
  findOwnedDrive
) => {
  if (!sharingContext || !(file.path || file.driveId) || !targetFolder.path)
    return null
  const { getSharedParentPath, hasSharedParent, byDocId } = sharingContext

  const needsSharingValidation =
    (getSharedParentPath && hasSharedParent && byDocId) ||
    !!file.driveId ||
    !!targetFolder.driveId

  if (!needsSharingValidation) return null

  try {
    const {
      areMovedFilesShared,
      isOriginParentShared,
      isTargetShared,
      isInsideSameSharedFolder
    } = analyzeSharingContext(
      file,
      targetFolder,
      sharingContext,
      await isSameOwnedDrive(findOwnedDrive, file, targetFolder)
    )

    if (isInsideSameSharedFolder) return null
    if (isOriginParentShared && !isTargetShared) return 'moveOutside'
    if (!areMovedFilesShared && isTargetShared) return 'moveInside'
    if (areMovedFilesShared && isTargetShared) return 'moveSharedInside'
  } catch (error) {
    logger.error('Failed to validate sharing context:', error)
  }

  return null
}

/**
 * Handles file renaming if needed.
 *
 * @param {CozyClient} client - Cozy client instance
 * @param {import('@/components/FolderPicker/types').File} file - File to rename
 */
const handleFileRename = async (client, file) => {
  if (!file.needsRename) return

  await client.collection(DOCTYPE_FILES).update({
    ...file,
    name: file.uniqueName,
    _rev: file._rev || file.meta.rev
  })
}

/**
 * Handles Nextcloud query refresh after move operations.
 *
 * @param {CozyClient} client - Cozy client instance
 * @param {import('@/components/FolderPicker/types').File} file - Moved file
 * @param {import('@/components/FolderPicker/types').File} targetFolder - Target folder
 */
const handleNextcloudRefresh = (client, file, targetFolder) => {
  const isMovingInsideNextcloud = targetFolder._type === NEXTCLOUD_FILE_ID
  const isMovingOutsideNextcloud =
    !isMovingInsideNextcloud && file._type === NEXTCLOUD_FILE_ID

  if (isMovingInsideNextcloud || isMovingOutsideNextcloud) {
    refreshNextcloudQueries(client, targetFolder, file, {
      isMovingInsideNextcloud,
      isMovingOutsideNextcloud
    })
  }
}

/**
 * Handles file/folder move operations with comprehensive sharing validation.
 * Checks for shared folder boundaries and shows appropriate validation modals.
 * Handles name conflicts and Nextcloud integration.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} file - The file or folder to move
 * @param {import('@/components/FolderPicker/types').File} targetFolder - The target folder for the move
 * @param {Object} [options={}] - Additional options
 * @param {Object} [options.sharingContext] - Sharing context for validation
 * @param {Function} [options.findOwnedDrive] - Lookup of the shared drives the user owns
 * @param {Function} [options.showMoveValidationModal] - Function to show move validation modals
 * @returns {Promise<Object>} The moved file/folder object
 */
const handleMoveWithValidation = async (
  client,
  file,
  targetFolder,
  options = {}
) => {
  const { sharingContext, findOwnedDrive, showMoveValidationModal } = options

  const modalType = showMoveValidationModal
    ? await getMoveValidationType(
        file,
        targetFolder,
        sharingContext,
        findOwnedDrive
      )
    : null
  if (modalType) {
    return createMoveWithConfirmation(
      showMoveValidationModal,
      modalType,
      file,
      targetFolder,
      client,
      findOwnedDrive
    )
  }

  await handleFileRename(client, file)

  const result = await executeMove(client, file, targetFolder, {
    findOwnedDrive
  })

  handleNextcloudRefresh(client, file, targetFolder)

  return result
}

/**
 * Refreshes Nextcloud queries after move/copy operations.
 *
 * @param {CozyClient} client - The cozy client instance
 * @param {import('@/components/FolderPicker/types').File} targetFolder - The target folder of the operation
 * @param {import('@/components/FolderPicker/types').File | null} [sourceFile=null] - The source file (for move operations)
 * @param {Object} [options={}] - Additional options
 * @param {boolean} [options.isMovingInsideNextcloud=false] - Whether moving into Nextcloud
 * @param {boolean} [options.isMovingOutsideNextcloud=false] - Whether moving out of Nextcloud
 */
const refreshNextcloudQueries = (
  client,
  targetFolder,
  sourceFile = null,
  options = {}
) => {
  const { isMovingInsideNextcloud = false, isMovingOutsideNextcloud = false } =
    options

  if (isMovingInsideNextcloud || targetFolder._type === NEXTCLOUD_FILE_ID) {
    const queryId = computeNextcloudFolderQueryId({
      sourceAccount: targetFolder.cozyMetadata?.sourceAccount,
      path: targetFolder.path
    })
    client?.resetQuery(queryId)
  }

  if (isMovingOutsideNextcloud && sourceFile) {
    const queryId = computeNextcloudFolderQueryId({
      sourceAccount: sourceFile.cozyMetadata?.sourceAccount,
      path: sourceFile.path
    })
    client?.resetQuery(queryId)
  }
}
