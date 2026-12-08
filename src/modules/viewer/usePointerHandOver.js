import { useEffect, useMemo } from 'react'

import { replaceLocation } from '@/hooks/helpers'
import { pointerOpenURLOf } from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'

/**
 * The files the arrows of the viewer go through: they skip the pointers, each
 * of which would leave Drive for its app, except the file shown, and the index
 * of the file shown among them.
 */
export const useBrowsableFiles = (files, fileId) => {
  const { apps } = usePointerApps()
  return useMemo(() => {
    const browsableFiles = files.filter(
      f => f.id === fileId || !pointerOpenURLOf(apps, f)
    )
    const currentIndex = browsableFiles.findIndex(f => f.id === fileId)
    return { browsableFiles, currentIndex }
  }, [files, fileId, apps])
}

/**
 * Hands a pointer over to its app, as a click in a list does, whatever led to
 * the viewer: a search result or a link. True while the viewer must not show
 * the file: it leaves for its app, or its app is not known yet.
 */
export const usePointerHandOver = (file, { enabled }) => {
  const shouldResolve = enabled && Boolean(file?.metadata?.externalId)
  const { apps, loaded, failed } = usePointerApps({ enabled: shouldResolve })
  const url = shouldResolve ? pointerOpenURLOf(apps, file) : null
  useEffect(() => {
    if (url) replaceLocation(url)
  }, [url])
  const isAppPending = !loaded && !failed
  return Boolean(url) || (shouldResolve && isAppPending)
}
