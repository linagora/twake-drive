import {
  fetchPickerDocument,
  fetchPickerDocumentWithPath
} from '../FilePicker/documents'
import { getIntentData, getPickerNavigationConfig } from '../intentConfig'
import {
  prefetchPickerQuery,
  resolvePickerNavigation
} from '../pickerNavigation'

import { ROOT_DIR_ID } from '@/constants/config'
import {
  fetchSavedFolderSort,
  getDefaultFolderSort
} from '@/hooks/useFolderSort'
import { isNextcloudFile } from '@/modules/nextcloud/helpers'
import { buildDriveFolderQueries } from '@/queries'

const MOVE_TABS = ['drive', 'sharings']
const MAX_CONFIRM_LABEL_LENGTH = 256

function isConfirmLabel(label) {
  return (
    typeof label === 'string' &&
    label.trim() !== '' &&
    label.length <= MAX_CONFIRM_LABEL_LENGTH
  )
}

export function getMoveIntentConfig(intent, serviceData = null) {
  const data = getIntentData(intent, serviceData) || {}
  return {
    ...getPickerNavigationConfig(data, MOVE_TABS),
    fileIds: data.fileIds ?? null,
    confirmLabel: isConfirmLabel(data.confirmLabel) ? data.confirmLabel : null
  }
}

function hasValidSourceIds(fileIds) {
  return (
    Array.isArray(fileIds) &&
    fileIds.length > 0 &&
    fileIds.every(id => typeof id === 'string' && Boolean(id.trim()))
  )
}

function hasValidMoveTabs(tabs) {
  return (
    Array.isArray(tabs) &&
    tabs.includes('drive') &&
    tabs.every(tab => MOVE_TABS.includes(tab))
  )
}

function isLocalSource(document) {
  return (
    !document.driveId &&
    !document.orgDrive &&
    !document.driveOwner &&
    !isNextcloudFile(document) &&
    document.cozyMetadata?.createdByApp !== 'nextcloud'
  )
}

function isAccessibleSource(document, id) {
  return (
    document &&
    document._id === id &&
    document._type === 'io.cozy.files' &&
    document.type === 'file' &&
    !document.trashed &&
    !document._deleted &&
    isLocalSource(document)
  )
}

async function fetchMoveSource(client, id) {
  const document = await fetchPickerDocument(client, id)
  if (!isAccessibleSource(document, id)) {
    throw new Error('MOVE sources must be accessible local files')
  }
  return fetchPickerDocumentWithPath(client, document)
}

export async function initializeMoveIntent(client, config) {
  if (!hasValidSourceIds(config.fileIds)) {
    throw new Error('MOVE requires a non-empty array of local file IDs')
  }
  if (!hasValidMoveTabs(config.tabs)) {
    throw new Error(
      'Invalid MOVE tabs: Drive is required; Recents is not supported'
    )
  }

  const entries = await Promise.all(
    [...new Set(config.fileIds)].map(id => fetchMoveSource(client, id))
  )
  const navigation = await resolvePickerNavigation(client, config)
  const { folderId } = navigation.initialLocation

  const initialSort =
    (await fetchSavedFolderSort(client)) ?? getDefaultFolderSort(ROOT_DIR_ID)
  const queries = buildDriveFolderQueries(folderId, initialSort)
  // Show the first available rows without waiting for the slower half of the listing.
  await Promise.race(queries.map(query => prefetchPickerQuery(client, query)))
  return { ...navigation, entries, initialSort }
}
