import { getIllegalCharacters } from 'cozy-stack-client/dist/getIllegalCharacter'

import { DOCTYPE_FILES } from '@/lib/doctypes'
import { UPLOAD_MAGIC_FOLDER_IDS } from '@/lib/magicFolders'
import {
  addUploadReference,
  getUploadReference
} from '@/modules/services/uploadReference'
import {
  isConflictError,
  uploadWithRenamedFile
} from '@/modules/upload/conflictResolution'
import { buildFileOrFolderByIdQuery } from '@/queries'

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function getUploadName(name) {
  if (
    name.trim() === '.' ||
    name.trim() === '..' ||
    getIllegalCharacters(name)
  ) {
    throw new Error('Invalid file name')
  }
  return name.trim()
}

function getUploadFolderId(folderId) {
  if (folderId.includes('/') && !UPLOAD_MAGIC_FOLDER_IDS.includes(folderId)) {
    throw new Error('Unsupported destination')
  }
  return folderId
}

function getUploadSourceUrl(url) {
  let source
  try {
    source = new URL(url)
  } catch {
    throw new Error('Invalid source URL')
  }
  if (
    !['http:', 'https:'].includes(source.protocol) ||
    !source.hostname ||
    source.username ||
    source.password
  ) {
    throw new Error('Source URL must be HTTP(S) without credentials')
  }
  return url
}

function getUploadConfig(data) {
  if (!data || typeof data !== 'object') throw new Error('Invalid upload data')
  const { url, folderId, name } = data
  if (
    !isNonEmptyString(url) ||
    !isNonEmptyString(folderId) ||
    !isNonEmptyString(name)
  ) {
    throw new Error('url, folderId and name are required')
  }
  const validatedName = getUploadName(name)
  const validatedFolderId = getUploadFolderId(folderId)
  return {
    url: getUploadSourceUrl(url),
    folderId: validatedFolderId,
    name: validatedName,
    reference: getUploadReference(data.reference)
  }
}

function getHttpErrorStatus(error) {
  if (!error || typeof error !== 'object' || !('status' in error)) return null
  const { status } = error
  return typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 400 &&
    status <= 599
    ? status
    : null
}

export function normalizeUrlUploadError(error) {
  // Refused before anything is stored: the caller may send it again without
  // the reference, so the message stays
  if (error?.message === 'Unsupported reference') return error
  const status = getHttpErrorStatus(error)
  // FetchError's URL, reason and message can contain the signed SourceURL.
  const safeError = new Error(
    status ? `URL upload failed (HTTP ${status})` : 'URL upload failed'
  )
  return status ? Object.assign(safeError, { status }) : safeError
}

function isDirectoryWithId(folder) {
  return (
    !!folder &&
    typeof folder === 'object' &&
    '_id' in folder &&
    typeof folder._id === 'string' &&
    !!folder._id &&
    'type' in folder &&
    folder.type === 'directory'
  )
}

function getLocalFolderId(folder) {
  if (!isDirectoryWithId(folder)) {
    throw new Error('The destination is not a local Drive folder')
  }
  if (
    ('trashed' in folder && folder.trashed) ||
    folder._id === 'io.cozy.files.trash-dir' ||
    ('driveId' in folder && folder.driveId)
  ) {
    throw new Error('The destination is not a local Drive folder')
  }
  return folder._id
}

export async function getLocalDirId(client, folderId) {
  const query = buildFileOrFolderByIdQuery(getUploadFolderId(folderId))
  const result = await client.fetchQueryAndGetFromState({
    definition: query.definition(),
    options: query.options
  })
  return getLocalFolderId(result.data)
}

export async function uploadFileFromUrl(client, data, signal) {
  const config = getUploadConfig(data)
  signal.throwIfAborted()
  const dirId = await getLocalDirId(client, config.folderId)
  const createFile = async name => {
    signal.throwIfAborted()
    const response = await client.create(DOCTYPE_FILES, {
      type: 'file',
      sourceURL: config.url,
      dirId,
      name
    })
    return response.data
  }
  const document = await createFileOrRenamed(client, config, dirId, createFile)
  return addUploadReference(client, document, config.reference)
}

async function createFileOrRenamed(client, config, dirId, createFile) {
  try {
    return await createFile(config.name)
  } catch (error) {
    if (!isConflictError(error)) throw error
    const response = await uploadWithRenamedFile({
      client,
      name: config.name,
      dirID: dirId,
      createFile
    })
    return response.data
  }
}
