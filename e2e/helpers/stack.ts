import CozyClient from 'cozy-client'
import { getDefaultSchema } from 'cozy-stack-client/dist/NotesSchema'

import { stackExec } from './config'

/**
 * Stack-side helpers for tests that need to manipulate state the UI can't
 * reach. The expiration DatePicker has `minDate = today`, so a share link can
 * never be made expired through the UI; to test enforcement we create the
 * link with a future date and then backdate the permission's `expires_at`
 * directly on the stack.
 *
 * A share-by-link is an `io.cozy.permissions` doc. The stack lists them per
 * doctype at `/permissions/doctype/:doctype/shared-by-link` and updates them at
 * `/permissions/:id`. The update is restricted to the permission's parent, so
 * we use the drive app token (which created the link) rather than a plain
 * doctype token.
 */

interface PermissionDoc {
  id: string
  attributes: {
    expires_at?: string
    activity_report_enabled?: boolean
    permissions?: Record<string, { values?: string[]; verbs?: string[] }>
  }
}

/** Mint an app token for the drive app, the parent of the link permission. */
function driveAppToken(instance: string): string {
  return stackExec('instances', 'token-app', instance, 'drive')
}

/** Find the share-by-link permission whose rule targets `fileId`. */
export async function findLinkPermission(
  instance: string,
  fileId: string
): Promise<PermissionDoc> {
  const token = driveAppToken(instance)
  const res = await fetch(
    `http://${instance}/permissions/doctype/io.cozy.files/shared-by-link`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
    }
  )
  if (!res.ok) {
    throw new Error(
      `List sharedByLink permissions on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as { data: PermissionDoc[] }
  const match = body.data.find(doc =>
    Object.values(doc.attributes.permissions ?? {}).some(rule =>
      (rule.values ?? []).includes(fileId)
    )
  )
  if (!match) {
    throw new Error(
      `No share-by-link permission found for ${fileId} on ${instance}`
    )
  }
  return match
}

/** PATCH a permission's `expires_at` to an arbitrary instant (past = expired). */
export async function setLinkExpiry(
  instance: string,
  permissionId: string,
  expiresAt: Date
): Promise<void> {
  const token = driveAppToken(instance)
  const res = await fetch(`http://${instance}/permissions/${permissionId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      data: {
        type: 'io.cozy.permissions',
        id: permissionId,
        attributes: { expires_at: expiresAt.toISOString() }
      }
    })
  })
  if (!res.ok) {
    throw new Error(
      `PATCH permission ${permissionId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
}

/**
 * Version-history helpers. Overwriting a file, which the stack records as a
 * version, is quicker over HTTP than through the upload conflict dialog.
 */

export const ROOT_DIR_ID = 'io.cozy.files.root-dir'

/** `min_delay_between_two_versions` as set for the e2e stack in `e2e/cozy.yml`. */
const MIN_VERSION_DELAY_MS = 1000

/**
 * The stack discards a new version when the previous one is younger than
 * `min_delay_between_two_versions`, so consecutive overwrites have to be
 * spaced out for each of them to be kept.
 */
export function waitForVersionWindow(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, MIN_VERSION_DELAY_MS + 100))
}

export function makeFilesToken(instance: string): string {
  return stackExec('instances', 'token-cli', instance, 'io.cozy.files')
}

interface FileRef {
  instance: string
  fileId: string
}

export function makeCozyClient(instance: string, token: string): CozyClient {
  return new CozyClient({
    uri: `http://${instance}`,
    token,
    schema: { files: { doctype: 'io.cozy.files' } }
  })
}

/** Create a file at the root of the instance, text by default, and return its id. */
export async function createFile({
  instance,
  name,
  content,
  parentId = ROOT_DIR_ID,
  contentType = 'text/plain',
  token = makeFilesToken(instance)
}: {
  instance: string
  name: string
  content: string | Uint8Array
  parentId?: string
  contentType?: string
  token?: string
}): Promise<string> {
  const res = await fetch(
    `http://${instance}/files/${parentId}?Type=file&Name=${encodeURIComponent(name)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': contentType
      },
      body: content as BodyInit
    }
  )
  if (!res.ok) {
    throw new Error(
      `Create file ${name} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as { data: { id: string } }
  return body.data.id
}

/** Create a note at the root of the instance and return its file id and
 * name. The stack names the file after the title, plus `.cozy-note`. */
export async function createNote({
  instance,
  title,
  parentId = ROOT_DIR_ID,
  token = makeFilesToken(instance)
}: {
  instance: string
  title: string
  parentId?: string
  token?: string
}): Promise<{ id: string; name: string }> {
  const res = await fetch(`http://${instance}/notes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/vnd.api+json'
    },
    body: JSON.stringify({
      data: {
        type: 'io.cozy.notes.documents',
        attributes: {
          title,
          schema: getDefaultSchema(),
          dir_id: parentId
        }
      }
    })
  })
  if (!res.ok) {
    throw new Error(
      `Create note ${title} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as {
    data: { id: string; attributes: { name: string } }
  }
  return { id: body.data.id, name: body.data.attributes.name }
}

/** Create a shortcut (a `.url` file) to `url` and return its id. */
export async function createShortcut({
  instance,
  name,
  url,
  parentId = ROOT_DIR_ID,
  token = makeFilesToken(instance)
}: {
  instance: string
  name: string
  url: string
  parentId?: string
  token?: string
}): Promise<string> {
  const res = await fetch(`http://${instance}/shortcuts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/vnd.api+json'
    },
    body: JSON.stringify({
      data: {
        type: 'io.cozy.files.shortcuts',
        attributes: { name, url, dir_id: parentId }
      }
    })
  })
  if (!res.ok) {
    throw new Error(
      `Create shortcut ${name} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as { data: { id: string } }
  return body.data.id
}

interface SharingDoc {
  id: string
  attributes: {
    drive?: boolean
    rules?: { values?: string[] }[]
  }
}

/** Return the id of the shared drive whose root is `fileId`, as seen by its
 * owner. The id is the same on every member's instance. */
export async function findDriveSharingIdForFile({
  instance,
  fileId,
  token = makeFilesToken(instance)
}: {
  instance: string
  fileId: string
  token?: string
}): Promise<string> {
  const res = await fetch(
    `http://${instance}/sharings/doctype/io.cozy.files?shared_docs=false`,
    { headers: { Authorization: `Bearer ${token}` } }
  )
  if (!res.ok) {
    throw new Error(
      `List sharings on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as { data: SharingDoc[] }
  const sharing = body.data.find(
    doc =>
      doc.attributes.drive === true &&
      doc.attributes.rules?.[0]?.values?.includes(fileId)
  )
  if (!sharing) {
    throw new Error(`No shared drive on ${instance} has ${fileId} as root`)
  }
  return sharing.id
}

/** Return the root-level folder named `name`, creating it when absent. */
export async function ensureRootFolder(
  instance: string,
  name: string
): Promise<string> {
  const headers = {
    Authorization: `Bearer ${makeFilesToken(instance)}`,
    Accept: 'application/json'
  }
  const listRes = await fetch(`http://${instance}/files/${ROOT_DIR_ID}`, {
    headers
  })
  if (!listRes.ok) {
    throw new Error(
      `List root files on ${instance} failed (${listRes.status}): ${await listRes.text()}`
    )
  }
  const body = (await listRes.json()) as {
    included?: {
      id: string
      attributes?: { name?: string; type?: string }
    }[]
  }
  const existingFolder = body.included?.find(
    doc => doc.attributes?.name === name && doc.attributes?.type === 'directory'
  )
  if (existingFolder) return existingFolder.id

  return createFolder({ instance, name })
}

/** Create a folder on the instance and return its id. */
export async function createFolder({
  instance,
  name,
  parentId = ROOT_DIR_ID
}: {
  instance: string
  name: string
  parentId?: string
}): Promise<string> {
  const headers = {
    Authorization: `Bearer ${makeFilesToken(instance)}`,
    Accept: 'application/json'
  }
  const createRes = await fetch(
    `http://${instance}/files/${parentId}?Type=directory&Name=${encodeURIComponent(name)}`,
    { method: 'POST', headers }
  )
  if (!createRes.ok) {
    throw new Error(
      `Create folder ${name} on ${instance} failed (${createRes.status}): ${await createRes.text()}`
    )
  }
  const created = (await createRes.json()) as { data: { id: string } }
  return created.data.id
}

/** Overwrite a file's content, which makes the stack keep the former one as a version. */
export async function overwriteFile({
  instance,
  fileId,
  content
}: FileRef & { content: string }): Promise<void> {
  const res = await fetch(`http://${instance}/files/${fileId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      'Content-Type': 'text/plain'
    },
    body: content
  })
  if (!res.ok) {
    throw new Error(
      `Overwrite file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
}

/** Trash a root-level file or folder by name. Trashing a shared folder
 * revokes its members, so cross-instance test fixtures can clean up their
 * sharings here. No-op when the name does not exist. */
export async function trashByName(
  instance: string,
  name: string
): Promise<void> {
  const listRes = await fetch(`http://${instance}/files/${ROOT_DIR_ID}`, {
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      Accept: 'application/json'
    }
  })
  if (!listRes.ok) {
    throw new Error(
      `List root files on ${instance} failed (${listRes.status}): ${await listRes.text()}`
    )
  }
  const body = (await listRes.json()) as {
    included?: { id: string; attributes?: { name?: string } }[]
  }
  const doc = (body.included ?? []).find(item => item.attributes?.name === name)
  if (!doc) return
  const delRes = await fetch(`http://${instance}/files/${doc.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${makeFilesToken(instance)}` }
  })
  if (!delRes.ok) {
    throw new Error(
      `Trash ${name} (${doc.id}) on ${instance} failed (${delRes.status}): ${await delRes.text()}`
    )
  }
}

/** Trash a file or folder by id, regardless of its current parent folder. */
export async function trashById(
  instance: string,
  fileId: string
): Promise<void> {
  const delRes = await fetch(`http://${instance}/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${makeFilesToken(instance)}` }
  })
  if (!delRes.ok) {
    throw new Error(
      `Trash ${fileId} on ${instance} failed (${delRes.status}): ${await delRes.text()}`
    )
  }
}

/** Trash a file or folder by its root-relative path. Like trashByName, it
 * revokes the members of a shared folder, but reads no list, which has pages.
 * No-op when the path does not exist. */
export async function trashByPath(
  instance: string,
  path: string
): Promise<void> {
  const { data } = await fetchFileMetadataByPath({ instance, path })
  if (data) await trashById(instance, data.id)
}

/** The names in a folder, read on the instance that stores it. */
export async function fetchFolderNames(
  instance: string,
  folderId: string
): Promise<string[]> {
  const res = await fetch(`http://${instance}/files/${folderId}`, {
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      Accept: 'application/json'
    }
  })
  if (!res.ok) {
    throw new Error(
      `List folder ${folderId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as {
    included?: { attributes?: { name?: string } }[]
  }
  return (body.included ?? []).map(item => item.attributes?.name ?? '').sort()
}

/** Download a file from its owner instance to verify its stored bytes. */
export async function fetchFileBytes({
  instance,
  fileId
}: FileRef): Promise<Uint8Array> {
  const res = await fetch(`http://${instance}/files/download/${fileId}`, {
    headers: { Authorization: `Bearer ${makeFilesToken(instance)}` }
  })
  if (!res.ok) {
    throw new Error(
      `Download file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  return new Uint8Array(await res.arrayBuffer())
}

/** Download a file from its owner instance to verify its stored content. */
export async function fetchFileContent({
  instance,
  fileId
}: FileRef): Promise<string> {
  const res = await fetch(`http://${instance}/files/download/${fileId}`, {
    headers: { Authorization: `Bearer ${makeFilesToken(instance)}` }
  })
  if (!res.ok) {
    throw new Error(
      `Download file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  return await res.text()
}

/** Read file metadata by its root-relative path. */
export async function fetchFileMetadataByPath({
  instance,
  path
}: {
  instance: string
  path: string
}): Promise<{
  status: number
  data: { id: string; attributes: { name?: string; type?: string } } | null
}> {
  const res = await fetch(
    `http://${instance}/files/metadata?Path=${encodeURIComponent(path)}`,
    {
      headers: {
        Authorization: `Bearer ${makeFilesToken(instance)}`,
        Accept: 'application/json'
      }
    }
  )
  if (res.status === 404) return { status: res.status, data: null }
  if (!res.ok) {
    throw new Error(
      `Get file metadata for ${path} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as {
    data: { id: string; attributes: { name?: string; type?: string } }
  }
  return { status: res.status, data: body.data }
}

/** Number of versions the stack currently keeps for a file. */
export async function countFileVersions({
  instance,
  fileId
}: FileRef): Promise<number> {
  const res = await fetch(`http://${instance}/files/${fileId}`, {
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      Accept: 'application/json'
    }
  })
  if (!res.ok) {
    throw new Error(
      `Get file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
  const body = (await res.json()) as {
    included?: { type: string }[]
  }
  return (body.included ?? []).filter(
    doc => doc.type === 'io.cozy.files.versions'
  ).length
}

/** Rename a file or folder, or move it to the folder `dir_id`. */
export async function patchFile({
  instance,
  fileId,
  attributes
}: FileRef & {
  attributes: { name?: string; dir_id?: string }
}): Promise<void> {
  const res = await fetch(`http://${instance}/files/${fileId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      'Content-Type': 'application/vnd.api+json'
    },
    body: JSON.stringify({
      data: { type: 'io.cozy.files', id: fileId, attributes }
    })
  })
  if (!res.ok) {
    throw new Error(
      `Patch file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
}

/** Move a file or folder into (`into: true`) or out of the shared drive
 * `sharingId` of its owner: the stack refuses such a move by PATCH. */
export async function moveAcrossDrive({
  instance,
  sharingId,
  id,
  isDir = false,
  dirId,
  into
}: {
  instance: string
  sharingId: string
  id: string
  isDir?: boolean
  dirId: string
  into: boolean
}): Promise<void> {
  const drive = { instance: `http://${instance}`, sharing_id: sharingId }
  const res = await fetch(`http://${instance}/sharings/drives/move`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${makeFilesToken(instance)}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      source: { ...(into ? {} : drive), [isDir ? 'dir_id' : 'file_id']: id },
      dest: { ...(into ? drive : {}), dir_id: dirId }
    })
  })
  if (!res.ok) {
    throw new Error(
      `Move ${id} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
}
