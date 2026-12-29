/** What the eu-dss desktop app reads from the eudss:// link Drive opens. */
export interface EuDssLink {
  operation: string
  docUrl: string
  callbackUrl: string
  state: string
}

export const parseEuDssLink = (link: string): EuDssLink => {
  const url = new URL(link)
  const docUrl = url.searchParams.get('doc_url')
  const callbackUrl = url.searchParams.get('callback_url')
  const state = url.searchParams.get('state')
  if (url.protocol !== 'eudss:' || !docUrl || !callbackUrl || !state) {
    throw new Error(`Not a complete eudss link: ${link}`)
  }
  return { operation: url.hostname, docUrl, callbackUrl, state }
}

/** Downloads the document the link names, as the desktop app does first. */
export async function downloadDocument(link: EuDssLink): Promise<Buffer> {
  const res = await fetch(link.docUrl)
  if (!res.ok) {
    throw new Error(`Download the document failed (${res.status})`)
  }
  return Buffer.from(await res.arrayBuffer())
}

/** Posts the signed result to the callback, as the desktop app does: the
 * token of the link goes back as a Bearer header. */
export async function postSignedResult(
  link: EuDssLink,
  body: Buffer
): Promise<void> {
  const token = new URL(link.callbackUrl).searchParams.get('token')
  const res = await fetch(link.callbackUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream'
    },
    body: new Uint8Array(body)
  })
  if (!res.ok) {
    throw new Error(`Post the signed result failed (${res.status})`)
  }
}
