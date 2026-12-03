import React, {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef
} from 'react'

import { useSharingContext } from 'cozy-sharing'

const LoadedSharingContext = createContext()

const FIRST_LOAD_GRACE_MS = 5000

// The value of the sharing context is a snapshot: the one taken before the
// sharings are loaded never tells that they are
const LoadedSharingProvider = ({ children }) => {
  const sharingContext = useSharingContext()
  const latestRef = useRef(sharingContext)
  const waitersRef = useRef([])

  useLayoutEffect(() => {
    latestRef.current = sharingContext
    if (!sharingContext.allLoaded) return
    const waiters = waitersRef.current
    waitersRef.current = []
    waiters.forEach(resolve => resolve(sharingContext))
  }, [sharingContext])

  const fetchLoadedSharingContext = useCallback(async () => {
    if (latestRef.current.allLoaded) return latestRef.current
    return new Promise((resolve, reject) => {
      waitersRef.current.push(resolve)
      // The first load may have failed: load them again. If that fails too, the
      // first one may still be running
      latestRef.current.refresh().catch(error => {
        setTimeout(() => reject(error), FIRST_LOAD_GRACE_MS)
      })
    })
  }, [])

  return (
    <LoadedSharingContext.Provider value={fetchLoadedSharingContext}>
      {children}
    </LoadedSharingContext.Provider>
  )
}

/**
 * @returns {() => Promise<Object>} Returns the sharing context once the sharings are loaded, and rejects when they cannot be
 */
const useFetchLoadedSharingContext = () => useContext(LoadedSharingContext)

export { LoadedSharingProvider, useFetchLoadedSharingContext }
