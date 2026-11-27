import chunk from 'lodash/chunk'

import { DOCTYPE_FILES } from '@/lib/doctypes'
import { isReference } from '@/modules/services/uploadReference'

const MAX_LOOKUP_REFERENCES = 100
const MAX_PARALLEL_LOOKUPS = 5

const isLookupSize = references =>
  Array.isArray(references) &&
  references.length > 0 &&
  references.length <= MAX_LOOKUP_REFERENCES

export const getLookupReferences = data => {
  const references = data?.references
  if (!isLookupSize(references)) {
    throw new Error(
      `references must hold 1 to ${MAX_LOOKUP_REFERENCES} references`
    )
  }
  if (!references.every(isReference)) throw new Error('Unsupported reference')
  const unique = new Map(references.map(({ type, id }) => [id, { type, id }]))
  return [...unique.values()]
}

// Only what opens the file: nothing about its folders, which a caller could
// otherwise walk up by asking again
const toFoundFile = files => {
  const file = files.find(({ trashed }) => !trashed)
  return file ? { fileId: file._id } : null
}

const fetchFoundFileEntries = (collection, references) =>
  Promise.all(
    references.map(async ({ type, id }) => {
      const { included } = await collection.findReferencedBy({
        _type: type,
        _id: id
      })
      return [id, toFoundFile(included)]
    })
  )

export const lookupReferencedFiles = async (client, data) => {
  const references = getLookupReferences(data)
  const collection = client.collection(DOCTYPE_FILES)
  // Each lookup costs the Stack two CouchDB view reads: a few at a time
  const found = []
  for (const batch of chunk(references, MAX_PARALLEL_LOOKUPS)) {
    found.push(...(await fetchFoundFileEntries(collection, batch)))
  }
  return { files: Object.fromEntries(found) }
}
