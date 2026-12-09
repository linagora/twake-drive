import { useEffect } from 'react'

import { useClient } from 'cozy-client'

import { runLookup } from '@/modules/services/runLookup'

const Lookup = ({ service }) => {
  const client = useClient()

  useEffect(() => {
    const controller = new AbortController()
    runLookup(client, service, controller.signal)
    return () => controller.abort()
  }, [client, service])

  return null
}

export default Lookup
