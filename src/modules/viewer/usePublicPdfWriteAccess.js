import { useEffect, useState } from 'react'

import { useClient } from 'cozy-client'
import { fetchOwn, isReadOnly } from 'cozy-client/dist/models/permission'

import { fetchFolder } from '@/modules/breadcrumb/utils/fetchFolder'
import { isPdf } from '@/modules/views/Pdf/helpers'

const matchesScope = ({ rule, doc, isFile }) => {
  if (!rule.values?.length) return true
  if (!rule.selector)
    return rule.values.includes(doc.id) || rule.values.includes(doc.dir_id)
  const selectors = isFile
    ? ['name', 'type', 'mime', 'class']
    : ['name', 'type']
  return (
    selectors.includes(rule.selector) &&
    rule.values.includes(doc[rule.selector])
  )
}

// A public edit relay can select a child rather than the root of the share.
// Match the file or an ancestor even for a token with a single rule.
const fetchPublicWriteAccess = async (client, file) => {
  const rules = (await fetchOwn(client)).filter(
    p => p.type === 'io.cozy.files' && !isReadOnly(p, { writability: ['PUT'] })
  )
  if (!rules.length) return false
  let doc = file
  const visited = new Set()
  while (doc && !visited.has(doc.id)) {
    visited.add(doc.id)
    if (rules.some(rule => matchesScope({ rule, doc, isFile: doc === file })))
      return true
    if (!doc.dir_id) break
    doc = await fetchFolder({ client, folderId: doc.dir_id })
  }
  return false
}

export const usePublicPdfWriteAccess = (file, isReadOnly) => {
  const client = useClient()
  const [writableFile, setWritableFile] = useState(null)
  const candidate = isReadOnly === false && isPdf(file) ? file : null

  useEffect(() => {
    let active = true
    const checkPermission = async () => {
      try {
        const canWrite = await fetchPublicWriteAccess(client, candidate)
        if (active) setWritableFile(canWrite ? candidate : null)
      } catch {
        if (active) setWritableFile(null)
      }
    }
    if (candidate) checkPermission()
    return () => {
      active = false
    }
  }, [client, candidate])

  return Boolean(candidate && writableFile === candidate)
}
