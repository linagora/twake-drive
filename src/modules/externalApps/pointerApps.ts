import flag from 'cozy-flags'

type PointerFile = {
  _type?: string
  mime?: unknown
  metadata?: unknown
  pointer?: unknown
}

/**
 * A kind of pointer file an app declares in its manifest. Its MIME identifies
 * the owning app, and paths are relative to that app's client URL. Protected
 * pointers carry their identity in `pointer.externalId`; only legacy pointers
 * use `metadata.externalId`.
 */
export interface PointerRoute {
  mime: string
  /** Opens the document; `{externalId}` is replaced */
  open?: string
  /** Creates a document whose pointer goes in a folder; `{instance}` and `{dirId}` are replaced */
  create?: string
}

export interface PointerAppManifest {
  slug: string
  name?: string
  magic_folder?: string
  client_url_flag?: string
  pointers?: PointerRoute[]
}

export interface PointerApp {
  app: PointerAppManifest
  route: PointerRoute
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

const isPointerPath = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !value.includes('\\')

const normalizeRoute = (route: unknown): PointerRoute[] => {
  if (!isRecord(route) || !isNonEmptyString(route.mime)) return []
  return [
    {
      mime: route.mime,
      ...(isPointerPath(route.open) && { open: route.open }),
      ...(isPointerPath(route.create) && { create: route.create })
    }
  ]
}

const normalizeApp = (app: unknown): PointerAppManifest[] => {
  if (
    !isRecord(app) ||
    !isNonEmptyString(app.slug) ||
    !Array.isArray(app.pointers)
  )
    return []
  const pointers = app.pointers.flatMap(normalizeRoute)
  if (!pointers.length) return []
  const { client_url_flag, magic_folder, ...manifest } = app
  return [
    {
      ...manifest,
      slug: app.slug,
      name: typeof app.name === 'string' ? app.name : app.slug,
      ...(isNonEmptyString(magic_folder) && { magic_folder }),
      ...(isNonEmptyString(client_url_flag) && { client_url_flag }),
      pointers
    }
  ]
}

export const normalizePointerApps = (
  catalogue: unknown
): PointerAppManifest[] =>
  Array.isArray(catalogue) ? catalogue.flatMap(normalizeApp) : []

/** A path of the manifest with its placeholders replaced, each value URL-encoded. */
export const fillRoute = (
  template: string,
  values: Record<string, string>
): string =>
  template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key)
      ? encodeURIComponent(values[key])
      : placeholder
  )

const routeOf = (
  app: PointerAppManifest,
  mime: string
): PointerRoute | undefined => app.pointers?.find(p => p.mime === mime)

const DOCS_POINTERS_FLAG = 'drive.docs-v2.enabled'
const GRIST_POINTERS_FLAG = 'drive.grist-v2.enabled'
export const GRIST_MIME = 'application/vnd.twake.grist'

/** Grist pointers have their own flag; every other kind stays on the Docs one. */
export const isPointerMimeEnabled = (mime: unknown): boolean =>
  Boolean(flag(mime === GRIST_MIME ? GRIST_POINTERS_FLAG : DOCS_POINTERS_FLAG))

export const arePointersEnabled = (): boolean =>
  isPointerMimeEnabled(GRIST_MIME) || isPointerMimeEnabled(null)

// With only the Docs flag on, a Grist pointer is recognized and stays
// unavailable: it must not reach the historical Grist route
const isProtectionEnabled = (mime: unknown): boolean =>
  mime === GRIST_MIME ? arePointersEnabled() : isPointerMimeEnabled(mime)

export const isProtectedPointer = (
  file?: PointerFile | null
): file is PointerFile & { pointer: unknown } =>
  isProtectionEnabled(file?.mime) &&
  file?._type === 'io.cozy.files' &&
  'pointer' in file

const isOpaqueId = (value: unknown): value is string => {
  // Stack trims Unicode whitespace before storing the opaque ID.
  if (
    typeof value !== 'string' ||
    value === '' ||
    /^\p{White_Space}|\p{White_Space}$/u.test(value)
  )
    return false
  // URL parsing removes standalone dot segments instead of preserving the ID.
  return value !== '.' && value !== '..'
}

const isMalformedDocsId = (mime: unknown, id: string): boolean =>
  mime === 'application/vnd.twake.docs' &&
  !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)

export const getProtectedPointerId = ({
  mime,
  pointer
}: PointerFile & { pointer: unknown }): string | null => {
  if (!isRecord(pointer)) return null
  const { externalId } = pointer
  if (!isOpaqueId(externalId) || isMalformedDocsId(mime, externalId))
    return null
  return externalId
}

const getLegacyExternalId = (file?: PointerFile | null): string | null => {
  if (isProtectedPointer(file)) return null
  const metadata = file?.metadata
  return isRecord(metadata) && isNonEmptyString(metadata.externalId)
    ? metadata.externalId
    : null
}

type PointerAppClaim = PointerApp | 'ambiguous' | null

type Catalogue = PointerAppManifest[] | null | undefined

const getMimeClaim = (apps: Catalogue, mime: string): PointerAppClaim => {
  let claim: PointerApp | null = null
  for (const app of apps ?? []) {
    const route = routeOf(app, mime)
    if (!route) continue
    if (claim && claim.app.slug !== app.slug) return 'ambiguous'
    claim ??= { app, route }
  }
  return claim
}

/** Resolve a pointer's MIME claim without treating ambiguity as an unclaimed file. */
export const pointerAppOf = ({
  apps,
  file,
  externalId = getLegacyExternalId(file)
}: {
  apps: Catalogue
  file?: PointerFile | null
  externalId?: string | null
}): PointerAppClaim => {
  const mime = file?.mime
  return externalId && typeof mime === 'string'
    ? getMimeClaim(apps, mime)
    : null
}

/** Where a pointer file opens: the open path of its app, on the client URL of the app. */
export const pointerOpenURLOf = ({
  apps,
  file,
  externalId = getLegacyExternalId(file)
}: {
  apps: Catalogue
  file?: PointerFile | null
  externalId?: string | null
}): string | null => {
  const pointer = pointerAppOf({ apps, file, externalId })
  if (!pointer || pointer === 'ambiguous' || !externalId) return null
  for (const route of pointer.app.pointers ?? []) {
    if (route.mime !== pointer.route.mime || !route.open) continue
    const url = buildPointerURL({
      app: pointer.app,
      path: route.open,
      values: { externalId }
    })
    if (url !== null) return url
  }
  return null
}

/** The apps that create documents from Drive, one entry per kind of pointer. */
export const creatablePointerApps = (apps: Catalogue): PointerApp[] =>
  (apps ?? []).flatMap(app =>
    (app.pointers ?? [])
      .filter(
        route => route.create && getMimeClaim(apps, route.mime) !== 'ambiguous'
      )
      .map(route => ({ app, route }))
  )

/**
 * The client URL of an app, without trailing slash: the value of the flag its
 * manifest names, as the stack resolves it. Null when the app is served by the
 * stack, or when the flag is not set.
 */
export const clientURLOf = (app: PointerAppManifest): string | null => {
  const value: unknown = app.client_url_flag ? flag(app.client_url_flag) : null
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.href !== url.origin + url.pathname
    )
      return null
    return url.href.replace(/\/+$/, '')
  } catch {
    return null
  }
}

export const buildPointerURL = ({
  app,
  path,
  values
}: {
  app: PointerAppManifest
  path: string
  values: Record<string, string>
}): string | null => {
  const base = clientURLOf(app)
  if (!base || !isPointerPath(path)) return null
  try {
    const url = new URL(base + fillRoute(path, values))
    return url.href.startsWith(base + '/') ? url.href : null
  } catch {
    return null
  }
}
