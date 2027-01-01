import { makeFilesToken } from './stack'

export interface FileReference {
  type: string
  id: string
}

/** Links a file to the documents that reference it, over HTTP, so a LOOKUP
 * intent can find it by reference. */
export async function referenceFile(
  instance: string,
  fileId: string,
  references: FileReference[]
): Promise<void> {
  const res = await fetch(
    `http://${instance}/files/${fileId}/relationships/referenced_by`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${makeFilesToken(instance)}`,
        'Content-Type': 'application/vnd.api+json'
      },
      body: JSON.stringify({ data: references })
    }
  )
  if (!res.ok) {
    throw new Error(
      `Reference file ${fileId} on ${instance} failed (${res.status}): ${await res.text()}`
    )
  }
}
