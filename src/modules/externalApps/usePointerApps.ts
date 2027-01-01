import { useMemo } from 'react'

import { useQuery } from 'cozy-client'

import {
  GRIST_MIME,
  isPointerMimeEnabled,
  normalizePointerApps,
  type PointerAppManifest
} from '@/modules/externalApps/pointerApps'
import { buildAppsQuery } from '@/queries'

const NO_POINTER_APPS = { apps: [], loaded: true, failed: false }

/**
 * The installed apps, with the pointer files their manifests declare. With
 * the flag of a kind of pointer off (drive.docs-v2.enabled, drive.grist-v2.enabled
 * for Grist), Drive knows no pointer of that kind and behaves as before.
 */
export const usePointerApps = ({
  enabled = true,
  // For folder badges, which open nothing: keeps the apps whose flag is off
  isUnfiltered = false
} = {}): {
  apps: PointerAppManifest[]
  loaded: boolean
  failed: boolean
} => {
  const docsEnabled = isPointerMimeEnabled(null)
  const gristEnabled = isPointerMimeEnabled(GRIST_MIME)
  const isEnabled = enabled && (docsEnabled || gristEnabled)
  const appsQuery = buildAppsQuery()
  const result = useQuery(appsQuery.definition, {
    ...appsQuery.options,
    enabled: isEnabled
  }) as {
    data?: unknown
    fetchStatus?: string
    lastFetch?: number | null
  }
  const catalogue = isEnabled ? result.data : null
  const installed = useMemo(() => normalizePointerApps(catalogue), [catalogue])
  const apps = useMemo(
    () =>
      installed.flatMap(app => {
        const pointers = app.pointers?.filter(route =>
          route.mime === GRIST_MIME ? gristEnabled : docsEnabled
        )
        return pointers?.length ? [{ ...app, pointers }] : []
      }),
    [installed, docsEnabled, gristEnabled]
  )
  if (!isEnabled) return NO_POINTER_APPS
  return {
    apps: isUnfiltered ? installed : apps,
    // As hasQueryBeenLoaded: loaded once, even while it refreshes
    loaded: result.fetchStatus === 'loaded' || Boolean(result.lastFetch),
    failed: result.fetchStatus === 'failed'
  }
}
