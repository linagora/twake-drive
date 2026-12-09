import { useEffect } from 'react'

import { useClient } from 'cozy-client'

import { runUpload } from '@/modules/services/runUpload'

export function Upload({ service }) {
  const client = useClient()

  useEffect(() => {
    const controller = new AbortController()
    const handleClose = () => controller.abort()
    window.addEventListener('pagehide', handleClose)
    runUpload(client, service, controller.signal)
    return () => {
      window.removeEventListener('pagehide', handleClose)
      controller.abort()
    }
  }, [client, service])

  return null
}
