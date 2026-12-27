import { useEffect, useMemo } from 'react'

import { replaceLocation } from '@/hooks/helpers'
import { isDocsWithoutApp } from '@/modules/externalApps/docsWithoutApp'
import {
  isProtectedPointer,
  pointerAppOf,
  pointerOpenURLOf
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'

/**
 * The files the arrows of the viewer go through: they skip the pointers, each
 * of which would leave Drive for its app or has none to open it, except the
 * file shown, and the index of the file shown among them.
 */
export const useBrowsableFiles = (files, fileId) => {
  const { apps } = usePointerApps()
  return useMemo(() => {
    const isPointer = f => {
      if (isProtectedPointer(f)) return true
      const url = pointerOpenURLOf({ apps, file: f })
      return (
        Boolean(url) ||
        pointerAppOf({ apps, file: f }) === 'ambiguous' ||
        isDocsWithoutApp(f, url)
      )
    }
    const browsableFiles = files.filter(f => f.id === fileId || !isPointer(f))
    const currentIndex = browsableFiles.findIndex(f => f.id === fileId)
    return { browsableFiles, currentIndex }
  }, [files, fileId, apps])
}

const hasLegacyClaim = file =>
  !isProtectedPointer(file) && Boolean(file?.metadata?.externalId)

const getCatalogueState = ({ shouldResolve, loaded, failed }) => {
  const isUnsettled = shouldResolve && !loaded
  return {
    isAppPending: isUnsettled && !failed,
    isAppFailed: isUnsettled && failed
  }
}

/**
 * Hands a pointer over to its app, as a click in a list does, whatever led to
 * the viewer. Embedded OPEN and nested actions can inspect the MIME claim
 * without redirecting the viewer.
 */
export const usePointerHandOver = (file, { enabled, handOver }) => {
  const shouldResolve = enabled && hasLegacyClaim(file)
  const { apps, loaded, failed } = usePointerApps({ enabled: shouldResolve })
  const isAmbiguous =
    shouldResolve && pointerAppOf({ apps, file }) === 'ambiguous'
  const url =
    shouldResolve && handOver ? pointerOpenURLOf({ apps, file }) : null
  useEffect(() => {
    if (url) replaceLocation(url)
  }, [url])
  const { isAppPending, isAppFailed } = getCatalogueState({
    shouldResolve,
    loaded,
    failed
  })
  return {
    isAmbiguous,
    isAppPending,
    isAppFailed,
    isHandingOver: handOver && (Boolean(url) || isAppPending)
  }
}
