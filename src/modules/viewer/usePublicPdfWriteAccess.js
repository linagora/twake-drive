import { useEffect, useState } from 'react'

import { useClient } from 'cozy-client'
import { fetchOwn, isReadOnly } from 'cozy-client/dist/models/permission'

import { fetchFolder } from '@/modules/breadcrumb/utils/fetchFolder'
import { isPdf } from '@/modules/views/Pdf/helpers'

const hasMatchingReference = ({ values, doc, isFile }) => {
  const references = doc.relationships?.referenced_by?.data ?? []
  // The Stack accepts a qualified reference only on the file itself.
  return references.some(
    ({ id, type }) =>
      values.includes(id) || (isFile && values.includes(`${type}/${id}`))
  )
}

const hasMatchingScalarScope = ({ selector, values, doc, isFile }) => {
  const selectors = isFile
    ? ['name', 'type', 'mime', 'class']
    : ['name', 'type']
  return selectors.includes(selector) && values.includes(doc[selector])
}

const matchesScope = ({ rule, doc, isFile }) => {
  const { selector, values } = rule
  if (!values?.length) return true
  if (!selector) return values.includes(doc.id) || values.includes(doc.dir_id)
  if (selector === 'tags')
    return (doc.tags ?? []).some(tag => values.includes(tag))
  if (selector === 'referenced_by')
    return hasMatchingReference({ values, doc, isFile })
  return hasMatchingScalarScope({ selector, values, doc, isFile })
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

export function usePublicPdfWriteAccess(file) {
  const client = useClient()
  const [result, setResult] = useState(null)
  // The folder rule may be read-only even when this PDF has a PUT grant.
  const candidate = isPdf(file) ? file : null

  useEffect(() => {
    if (!candidate) return
    let active = true
    const checkPermission = async () => {
      let canWrite = false
      try {
        canWrite = await fetchPublicWriteAccess(client, candidate)
      } catch {
        // A failed check must not enable editing.
      }
      if (active) setResult({ client, file: candidate, canWrite })
    }
    checkPermission()
    return () => {
      active = false
    }
  }, [client, candidate])

  const isCurrent = result?.client === client && result?.file === candidate
  return {
    canWrite: Boolean(isCurrent && result.canWrite),
    pending: Boolean(candidate && !isCurrent)
  }
}
