import { models } from 'cozy-client'
import logger from 'cozy-logger'

import { fetchPickerDocument, isWithinPickerRoot } from './FilePicker/documents'

import {
  filePickerSections,
  FILE_PICKER_RECENTS_ROOT_ID,
  FILE_PICKER_SHARINGS_ROOT_ID
} from '@/components/FilePicker/constants'
import {
  buildContentFolderQuery,
  buildCurrentFolderQuery
} from '@/components/FilePicker/queries'
import { ROOT_DIR_ID } from '@/constants/config'
import { getDefaultFolderSort } from '@/hooks/useFolderSort'
import { isTrashedDocument } from '@/modules/filelist/helpers'

function getFilePickerTabs(config) {
  const sections = config.restrictToDefaultDir
    ? [filePickerSections.DRIVE]
    : Object.values(filePickerSections)
  if (!Array.isArray(config.tabs) || config.tabs.length === 0) {
    throw new Error('Invalid File Picker tabs')
  }
  if (config.tabs.some(tab => !sections.includes(tab))) {
    throw new Error('Invalid File Picker tabs')
  }
  return sections.filter(section => config.tabs.includes(section))
}

function isValidDefaultDirId(id) {
  return typeof id === 'string' && Boolean(id)
}

function findLocalStartingFolder(folder) {
  if (!folder) return null
  if (!models.file.isDirectory(folder) || isTrashedDocument(folder)) return null
  return folder
}

async function fetchStartingFolder(client, config) {
  if (!isValidDefaultDirId(config.defaultDirId)) {
    throw new Error('defaultDirId must be a local folder ID')
  }
  let folder = null
  let resolutionError = null
  try {
    folder = await fetchPickerDocument(client, config.defaultDirId)
  } catch (error) {
    resolutionError = error
  }
  const localFolder = findLocalStartingFolder(folder)
  if (localFolder) return localFolder

  const error =
    resolutionError || new Error('defaultDirId is not an accessible folder')
  if (config.restrictToDefaultDir) throw error
  logger.warn(
    'File Picker starting folder unavailable; using Drive root',
    error
  )
  return null
}

export async function prefetchPickerQuery(client, query) {
  try {
    await client.query(query.definition(), query.options)
  } catch (error) {
    logger.warn('File Picker folder prefetch failed', error)
    // Clear failed prefetch from store so subsequent useQuery in the UI is not blocked by olderThan fetch policy
    try {
      await client.resetQuery?.(query.options.as)
    } catch (resetError) {
      logger.warn('File Picker failed to clear prefetch query', resetError)
    }
  }
}

function getRestrictedRoot(folderId, folder, restrictToDefaultDir) {
  return restrictToDefaultDir && folder
    ? { id: folderId, name: folder.name }
    : null
}

export async function resolvePickerNavigation(client, config) {
  const tabs = getFilePickerTabs(config)
  if (
    config.restrictToDefaultDir &&
    !isValidDefaultDirId(config.defaultDirId)
  ) {
    throw new Error('A restricted File Picker requires defaultDirId')
  }

  const section = tabs[0]
  let folderId = {
    [filePickerSections.DRIVE]: ROOT_DIR_ID,
    [filePickerSections.RECENTS]: FILE_PICKER_RECENTS_ROOT_ID,
    [filePickerSections.SHARINGS]: FILE_PICKER_SHARINGS_ROOT_ID
  }[section]
  let folder = null
  if (section === filePickerSections.DRIVE && config.defaultDirId !== null) {
    folder = await fetchStartingFolder(client, config)
    if (folder) folderId = config.defaultDirId
  }
  const restrictedRoot = getRestrictedRoot(
    folderId,
    folder,
    config.restrictToDefaultDir
  )

  return {
    ...config,
    tabs,
    initialLocation: { section, folderId, driveId: null },
    restrictedRoot
  }
}

export async function initializePickerNavigation(client, config) {
  const navigation = await resolvePickerNavigation(client, config)
  const { section, folderId } = navigation.initialLocation
  if (section === filePickerSections.DRIVE) {
    // What the picker asks for as it first renders (FilePicker: the sort of
    // useFolderSort, the current folder of useCurrentFolderResolver): the
    // queries are answered from the store instead of after the render. The
    // picker waits for its rows only: the folder is asked for at the same
    // time, and may come after the render.
    const content = prefetchPickerQuery(
      client,
      buildContentFolderQuery(folderId, getDefaultFolderSort(ROOT_DIR_ID))
    )
    void prefetchPickerQuery(client, buildCurrentFolderQuery(folderId))
    await content
  }
  return navigation
}

export async function canNavigateToPickerFolder(client, folder, rootId) {
  if (folder.driveId) return false
  try {
    const document = await fetchPickerDocument(client, folder._id ?? folder.id)
    return (
      models.file.isDirectory(document) &&
      (await isWithinPickerRoot(client, document, rootId))
    )
  } catch {
    return false
  }
}
