import { models } from 'cozy-client'
import { move } from 'cozy-client/dist/models/file'

import { filePickerSections } from '@/components/FilePicker/constants'
import { NEXTCLOUD_FILE_ID, ROOT_DIR_ID } from '@/constants/config'
import { DOCTYPE_FILES } from '@/lib/doctypes'
import logger from '@/lib/logger'
import { getParentPath, joinPath } from '@/lib/path'
import { isNextcloudFile } from '@/modules/nextcloud/helpers'

export function getItemId(item) {
  return item?._id ?? null
}

function isSameOrDescendantPath(candidatePath, ancestorPath) {
  if (typeof candidatePath !== 'string' || typeof ancestorPath !== 'string') {
    return false
  }
  return (
    candidatePath === ancestorPath ||
    (ancestorPath !== '/' &&
      candidatePath.startsWith(joinPath(ancestorPath, '')))
  )
}

export function isDirectoryItem(item) {
  return Boolean(item) && models.file.isDirectory(item)
}

function isCozyItem(item) {
  return (
    Boolean(item) &&
    !isNextcloudFile(item) &&
    item.cozyMetadata?.createdByApp !== 'nextcloud'
  )
}

export function isMoveBrowserItem(item) {
  return Boolean(item) && isCozyItem(item) && !item.driveOwner
}

export function isMoveDestinationFolder(item) {
  return isDirectoryItem(item) && isCozyItem(item) && !item.driveOwner
}

function isSameDrive(firstItem, secondItem) {
  return (firstItem?.driveId ?? null) === (secondItem?.driveId ?? null)
}

function isDescendantOfEntry(item, entry) {
  if (!isSameDrive(item, entry)) return false

  const itemId = getItemId(item)
  const entryId = getItemId(entry)
  if (itemId && entryId && itemId === entryId) return true
  if (!isCozyItem(item) || !isCozyItem(entry)) return false

  if (item.dir_id && entryId && item.dir_id === entryId) return true

  if (item.path && entry.path) {
    return isSameOrDescendantPath(item.path, entry.path)
  }

  return false
}

export function getMoveDestinationDisabledReason(
  item,
  entries,
  hasWriteAccess,
  allLoaded = true
) {
  if (!isMoveDestinationFolder(item)) return null

  const directoryEntries = entries.filter(isDirectoryItem)
  const sourceEntry = directoryEntries.find(entry =>
    isDescendantOfEntry(item, entry)
  )
  if (sourceEntry) {
    return getItemId(item) === getItemId(sourceEntry)
      ? 'Move.destinationSource'
      : 'Move.destinationDescendant'
  }

  if (allLoaded !== true) return 'Move.permissionsLoading'

  if (typeof hasWriteAccess === 'function') {
    const itemId = getItemId(item)
    if (itemId && !hasWriteAccess(itemId, item.driveId)) {
      return 'Move.destinationReadOnly'
    }
  }

  return null
}

export function isMoveDestination(
  item,
  entries,
  hasWriteAccess,
  allLoaded = true
) {
  return (
    isMoveDestinationFolder(item) &&
    !getMoveDestinationDisabledReason(item, entries, hasWriteAccess, allLoaded)
  )
}

function getEntryParentId(entry) {
  return (
    entry.dir_id ??
    (typeof entry.path === 'string' ? getParentPath(entry.path) : null)
  )
}

function isEntryInFolder(entry, folder) {
  if (!isSameDrive(entry, folder)) return false

  const folderId = getItemId(folder)
  if (entry.dir_id && folderId && entry.dir_id === folderId) return true
  if (!isCozyItem(entry) || !isCozyItem(folder)) return false
  return Boolean(
    entry.path && folder?.path && getParentPath(entry.path) === folder.path
  )
}

export function areAllEntriesInFolder(entries, folder) {
  return (
    entries.length > 0 && entries.every(entry => isEntryInFolder(entry, folder))
  )
}

export function hasUnknownEntryLocation(entries) {
  return entries.some(entry => !entry.dir_id && !entry.path)
}

export function isDestinationAllowed(
  destination,
  entries,
  hasWriteAccess,
  allLoaded,
  initialFolderId
) {
  if (!isMoveDestination(destination, entries, hasWriteAccess, allLoaded)) {
    return false
  }
  const isInitialFolder = getItemId(destination) === initialFolderId
  return !(
    isInitialFolder &&
    (areAllEntriesInFolder(entries, destination) ||
      hasUnknownEntryLocation(entries))
  )
}

/**
 * Where the destination browser opens: the folder the entries come from, in
 * My Drive or in its shared drive, or the root of My Drive.
 */
export function getInitialLocation({ currentFolder, entries, driveId = null }) {
  const rootLocation = {
    section: filePickerSections.DRIVE,
    folderId: ROOT_DIR_ID,
    driveId: null
  }
  const sourceFolderIds = new Set(entries.map(getEntryParentId).filter(Boolean))
  const folderDriveId = currentFolder?.driveId ?? driveId
  const isCozyFolder =
    currentFolder?._type === 'io.cozy.files' ||
    Boolean(folderDriveId && currentFolder?._id)

  if (!isCozyFolder || sourceFolderIds.size > 1) return rootLocation
  if (folderDriveId) {
    return {
      section: filePickerSections.SHARINGS,
      folderId: currentFolder._id,
      driveId: folderDriveId
    }
  }
  return { ...rootLocation, folderId: currentFolder?._id ?? ROOT_DIR_ID }
}

/**
 * Cancel file movement function
 * @param {object} client - The CozyClient instance
 * @param {import('cozy-client/types').IOCozyFile[]} entries - List of files moved
 * @param {import('cozy-client/types').IOCozyFile[]} trashedFiles - List of ids for files moved to the trash
 * @param {Function} registerCancelable - Function to register the promise
 * @param {Functione} refreshSharing - Function refresh sharing state
 */
export const cancelMove = async ({
  client,
  entries,
  trashedFiles,
  registerCancelable,
  showAlert,
  t,
  refreshSharing
}) => {
  try {
    await Promise.all(
      entries.map(entry =>
        registerCancelable(move(client, entry, { _id: entry.dir_id }))
      )
    )
    const fileCollection = client.collection(DOCTYPE_FILES)
    let restoreErrorsCount = 0
    await Promise.all(
      trashedFiles.map(id => {
        try {
          registerCancelable(fileCollection.restore(id))
        } catch {
          restoreErrorsCount++
        }
      })
    )
    if (restoreErrorsCount) {
      showAlert({
        message: t('Move.cancelledWithRestoreErrors', {
          subject: entries.length === 1 ? entries[0].name : '',
          smart_count: entries.length,
          restoreErrorsCount
        }),
        severity: 'secondary'
      })
    } else {
      showAlert({
        message: t('Move.cancelled', {
          subject: entries.length === 1 ? entries[0].name : '',
          smart_count: entries.length
        }),
        severity: 'secondary'
      })
    }
  } catch (e) {
    logger.warn(e)
    showAlert({
      message: t('Move.cancelled_error', { smart_count: entries.length }),
      severity: 'error'
    })
  } finally {
    if (refreshSharing) refreshSharing()
  }
}

/**
 * Gets a name for the entry if there is only one, or a sentence with the number of elements if there are several
 * @param {import('cozy-client/types').IOCozyFile[]} entries - List of files moved
 * @param {Function} t - Translation function
 * @returns {string} - Name for entries
 */
export const getEntriesName = (entries, t) => {
  return entries.length !== 1
    ? t('Move.multipleEntries', {
        smart_count: entries.length
      })
    : entries[0].name
}

export function computeNextcloudMoveDirections(folder, sourceEntry) {
  const isMovingInsideNextcloud = folder?._type === NEXTCLOUD_FILE_ID
  const isMovingOutsideNextcloud =
    !isMovingInsideNextcloud && sourceEntry?._type === NEXTCLOUD_FILE_ID

  return { isMovingInsideNextcloud, isMovingOutsideNextcloud }
}

export function isSharedDriveMove(folder, sourceEntries, sourceDriveId) {
  return Boolean(
    sourceDriveId ||
    folder?.driveId ||
    sourceEntries.some(entry => entry.driveId)
  )
}

/**
 * @typedef {Object} SharedDoc
 * @property {string[]} permissions - List of permissions
 * @property {string[]} sharings - List of sharings
 */

/**
 * Returns whether one of the entries that is shared not only by link
 * @param {import('cozy-client/types').IOCozyFile[]} entries - List of files moved
 * @param {Object<string, SharedDoc>} byDocId - Object with shared files by id from cozy-sharing
 * @returns {boolean} - Whether one of the entries that is shared not only by link
 */
export const hasOneOfEntriesShared = (entries, byDocId) => {
  const sharedEntries = entries.filter(({ _id }) => {
    const doc = byDocId[_id]
    if (doc === undefined) return false

    const onlySharedByLink =
      doc.permissions.length > 0 && doc.sharings.length === 0

    if (onlySharedByLink) return false

    return true
  })
  return sharedEntries.length > 0
}
