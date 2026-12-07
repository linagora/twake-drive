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

const getWriteGrant = (rule, isFile) => ({
  dependsOnFileName:
    isFile && rule.selector === 'name' && Boolean(rule.values?.length)
})

// A public edit relay can select a child rather than the root of the share.
// Match the file or an ancestor even for a token with a single rule.
const fetchPublicWriteGrant = async (client, file) => {
  const rules = (await fetchOwn(client)).filter(
    p => p.type === 'io.cozy.files' && !isReadOnly(p, { writability: ['PUT'] })
  )
  if (!rules.length) return null
  let doc = file
  const visited = new Set()
  while (doc && !visited.has(doc.id)) {
    visited.add(doc.id)
    const isFile = doc === file
    const rule = rules.find(rule => matchesScope({ rule, doc, isFile }))
    if (rule) return getWriteGrant(rule, isFile)
    if (!doc.dir_id) break
    doc = await fetchFolder({ client, folderId: doc.dir_id })
  }
  return null
}

// CozyClient may return new objects for the same permission inputs.
const getPdfPermissionKey = file => {
  if (!isPdf(file)) return null

  const { id, dir_id, type, mime, class: fileClass, tags } = file
  const references = file.relationships?.referenced_by?.data ?? []
  return JSON.stringify({
    id,
    dir_id,
    type,
    mime,
    class: fileClass,
    tags,
    relationships: {
      referenced_by: { data: references.map(({ id, type }) => ({ id, type })) }
    }
  })
}

const fetchPermissionResult = async ({ client, permissionKey, fileName }) => {
  let grant = null
  try {
    grant = await fetchPublicWriteGrant(client, {
      ...JSON.parse(permissionKey),
      name: fileName
    })
  } catch {
    // A failed check must not enable editing.
  }
  return { client, permissionKey, fileName, grant }
}

const isCurrentResult = ({ result, client, permissionKey, fileName }) =>
  result !== null &&
  result.client === client &&
  result.permissionKey === permissionKey &&
  (result.fileName === fileName || result.grant?.dependsOnFileName === false)

export const usePublicPdfWriteAccess = file => {
  const client = useClient()
  const [result, setResult] = useState(null)
  const permissionKey = getPdfPermissionKey(file)
  const fileName = file?.name

  useEffect(() => {
    if (!permissionKey) return
    let active = true
    const checkPermission = async () => {
      const nextResult = await fetchPermissionResult({
        client,
        permissionKey,
        fileName
      })
      if (active) setResult(nextResult)
    }
    checkPermission()
    return () => {
      active = false
    }
  }, [client, permissionKey, fileName])

  const current = isCurrentResult({ result, client, permissionKey, fileName })
    ? result
    : null
  // Do not restore an old grant if the inputs switch back before a check ends.
  if (result !== current) setResult(null)

  return {
    canWrite: Boolean(current?.grant),
    pending: Boolean(permissionKey && !current)
  }
}
