import { useMemo } from 'react'

import { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import {
  normalizePointerApps,
  type PointerAppManifest
} from '@/modules/externalApps/pointerApps'
import { buildAppsQuery } from '@/queries'

const NO_POINTER_APPS = { apps: [], loaded: true, failed: false }

/**
 * The installed apps, with the pointer files their manifests declare. With
 * drive.docs-v2.enabled off, Drive knows no pointer and behaves as before.
 */
export const usePointerApps = ({ enabled = true } = {}): {
  apps: PointerAppManifest[]
  loaded: boolean
  failed: boolean
} => {
  const isEnabled = enabled && Boolean(flag('drive.docs-v2.enabled'))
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
  const apps = useMemo(() => normalizePointerApps(catalogue), [catalogue])
  if (!isEnabled) return NO_POINTER_APPS
  return {
    apps,
    // As hasQueryBeenLoaded: loaded once, even while it refreshes
    loaded: result.fetchStatus === 'loaded' || Boolean(result.lastFetch),
    failed: result.fetchStatus === 'failed'
  }
}
