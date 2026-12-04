import { useEffect, useMemo, useReducer, useState } from 'react'

import { useClient } from 'cozy-client'
import CozyRealtime from 'cozy-realtime'
import { useSharingContext } from 'cozy-sharing'

import { hasWritableRecipient } from './recipientWriteAccess'

import { buildEffectiveRecipientsQuery } from '@/queries'

function useSharedFileRevision({ client, fileId, driveId, checkSources }) {
  const [revision, invalidate] = useReducer(n => n + 1, 0)
  useEffect(() => {
    if (!checkSources) return
    // The recipient's personal websocket does not see moves on the owner.
    const realtime = new CozyRealtime({ client, sharedDriveId: driveId })
    const onFileChange = doc => {
      // An ancestor that moved may no longer have its previous path.
      if (doc._id === fileId || doc.type === 'directory') invalidate()
    }
    realtime.subscribe('updated', 'io.cozy.files', onFileChange)
    realtime.subscribe('deleted', 'io.cozy.files', onFileChange)
    realtime.on('ready', invalidate)
    return () => {
      realtime.removeListener('ready', invalidate)
      realtime.stop()
    }
  }, [checkSources, client, driveId, fileId])
  return revision
}

async function fetchCurrentRecipients(client, query, options, isCurrent) {
  const fetchRecipients = () => client.query(query, options)
  // cozy-client joins an in-flight request for the same definition.
  // Drain it before fetching: it may predate the invalidation.
  if (client.getQueryFromState(options.as)?.fetchStatus === 'loading') {
    await fetchRecipients().catch(() => null)
    if (!isCurrent()) return null
  }
  return fetchRecipients()
}

function useEffectiveRecipients(client, scope) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!scope) return
    let current = true
    const refresh = async () => {
      const { definition, options } = buildEffectiveRecipientsQuery(scope)
      const query = definition()
      try {
        const response = await fetchCurrentRecipients(
          client,
          query,
          options,
          () => current
        )
        if (current) setResult({ scope, data: response?.data })
      } catch {
        if (current) setResult({ scope, data: null })
      }
    }
    refresh()
    return () => {
      current = false
    }
  }, [client, scope])
  return result
}

function getSharedPdfWriteResult({
  checkSources,
  directWrite,
  enabled,
  sharing,
  result,
  scope,
  fileId,
  driveId,
  client
}) {
  if (!checkSources)
    return {
      canWrite: Boolean(directWrite),
      pending: enabled && !sharing?.allLoaded
    }
  const canWrite =
    result?.scope === scope &&
    hasWritableRecipient({
      recipients: result.data,
      fileId,
      driveId,
      sharing,
      getInstanceUri: () => client.getStackClient().uri
    })
  return {
    canWrite: Boolean(canWrite),
    pending: result?.scope !== scope
  }
}

function shouldCheckWritableSources({
  enabled,
  fileId,
  driveId,
  sharing,
  directWrite
}) {
  if (!enabled || !fileId || !driveId) return false
  return Boolean(sharing?.allLoaded && !directWrite)
}

export const useSharedPdfWriteAccess = ({ fileId, driveId, enabled }) => {
  const client = useClient()
  const sharing = useSharingContext()
  const directWrite =
    enabled && sharing?.allLoaded && sharing.hasWriteAccess(fileId, driveId)
  const checkSources = shouldCheckWritableSources({
    enabled,
    fileId,
    driveId,
    sharing,
    directWrite
  })
  const revision = useSharedFileRevision({
    client,
    fileId,
    driveId,
    checkSources
  })
  // SharingProvider replaces sharings on membership changes, not on
  // effective-recipients reads. A previous answer cannot authorize a new scope.
  const sharings = sharing?.sharings
  const scope = useMemo(
    () => checkSources && { fileId, driveId, sharings, revision },
    [checkSources, fileId, driveId, sharings, revision]
  )
  const result = useEffectiveRecipients(client, scope)
  return getSharedPdfWriteResult({
    checkSources,
    directWrite,
    enabled,
    sharing,
    result,
    scope,
    fileId,
    driveId,
    client
  })
}
