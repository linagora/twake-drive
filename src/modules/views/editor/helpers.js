import { generateWebLink } from 'cozy-client'

/**
 * @typedef {Object} EditorRouteOptions
 * @property {string} [driveId] Id of the shared drive the file belongs to
 * @property {string} [fromPathname] Hash to redirect the user to when he comes back
 * @property {boolean} [fromPublicFolder] The document is opened from a public folder
 */

/**
 * Builds the in-app route to open a file in an editor mounted at `/${slug}`.
 *
 * @param {string} slug - The editor route prefix (e.g. "pdf", "excalidraw")
 * @param {string} fileId - Id of the file
 * @param {EditorRouteOptions} [options]
 * @returns {string}
 */
export const makeEditorFileRoute = (
  slug,
  fileId,
  { driveId, fromPathname, fromPublicFolder = false } = {}
) => {
  const params = new URLSearchParams()
  if (fromPathname) {
    params.append('redirectLink', `drive#${fromPathname}`)
  }
  if (fromPublicFolder) {
    params.append('fromPublicFolder', fromPublicFolder)
  }

  const searchParam = params.size > 0 ? `?${params.toString()}` : ''

  if (driveId) {
    return `/${slug}/${driveId}/${fileId}${searchParam}`
  }

  return `/${slug}/${fileId}${searchParam}`
}

/**
 * Reads the file binary, scoped to the shared drive when the file belongs to
 * one. The stack serves /download/:id without Cache-Control, so the browser
 * may reuse a stale copy for days on an old file: bypass the cache so an editor
 * never reopens (and then autosaves over) an outdated version.
 *
 * @param {object} client - cozy-client
 * @param {string} fileId - Id of the file
 * @param {string} [driveId] - Shared drive the file belongs to
 * @returns {Promise<Response>}
 */
export const fetchFileBinary = (client, fileId, driveId) => {
  const collection = client.collection(
    'io.cozy.files',
    driveId ? { driveId } : {}
  )
  return collection.stackClient.fetch(
    'GET',
    `${collection.prefix}/download/${encodeURIComponent(fileId)}`,
    undefined,
    { cache: 'no-store' }
  )
}

/**
 * Writes the edited content back to the file binary, scoped to the shared drive
 * when the file belongs to one.
 *
 * @param {object} client - cozy-client
 * @param {object} file - The io.cozy.files document being edited
 * @param {Blob|string|ArrayBuffer} content - The content to persist
 * @param {string} contentType - The MIME type to store
 */
export const updateFileBinary = (client, file, content, contentType) =>
  client
    .collection('io.cozy.files', file.driveId ? { driveId: file.driveId } : {})
    .updateFile(content, {
      fileId: file._id,
      name: file.name,
      contentType
    })

/**
 * Returns true when the stack resolved the file to another instance.
 * See https://docs.cozy.io/en/cozy-stack/files/#get-editorfile-idopen
 *
 * @param {object} params - Result of an editor `/open` route
 * @param {string} instanceUri - Current instance uri
 * @returns {boolean}
 */
export const shouldBeOpenedOnOtherInstance = ({ data }, instanceUri) => {
  if (!instanceUri) return false
  const instance = data?.attributes?.instance
  // new URL('http://undefined') is valid and would send the user there.
  if (typeof instance !== 'string') return false
  // Parse both sides alike: case, punycode and IPv6 brackets then compare equal.
  try {
    const docHost = new URL(`http://${instance}`).hostname
    return docHost !== new URL(instanceUri).hostname
  } catch {
    return false
  }
}

/**
 * Builds the URL where a shared document must be opened: the public Drive page
 * of the instance the stack resolved, with the sharecode that grants access.
 *
 * The three editor `/open` routes answer with the same attributes; only how the
 * target page is told which document to open differs, hence `hash` for the
 * editors mounted in Drive and `searchParams` for OnlyOffice.
 *
 * @param {object} params
 * @param {object} params.attributes - Attributes of an editor `/open` response
 * @param {string} [params.hash] - In-app route to open on the target page
 * @param {string[][]} [params.searchParams] - Extra query params for that page
 * @param {string} [params.redirectLink] - Where to send the user back to
 * @returns {string}
 */
export const makePublicEditorUrl = ({
  attributes,
  hash,
  searchParams = [],
  redirectLink
}) => {
  const { protocol, instance, subdomain, sharecode, public_name } = attributes

  const params = [['sharecode', sharecode], ...searchParams]
  if (public_name) params.push(['username', public_name])
  if (redirectLink) params.push(['redirectLink', redirectLink])

  return generateWebLink({
    cozyUrl: `${protocol}://${instance}`,
    slug: 'drive',
    subDomainType: subdomain,
    pathname: '/public/',
    searchParams: params,
    hash
  })
}

/**
 * The web link of a file in Drive, opened in its viewer
 *
 * @param {object} client - The cozy-client instance
 * @param {string} fileId - Id of the file
 * @returns {string}
 */
export const makeDriveFileWebLink = (client, fileId) =>
  generateWebLink({
    cozyUrl: client.getStackClient().uri,
    slug: 'drive',
    subDomainType: client.getInstanceOptions().subdomain,
    pathname: '/',
    hash: `/file/${fileId}`
  })
