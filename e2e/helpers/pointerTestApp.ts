import { execFileSync } from 'child_process'
import { randomUUID } from 'crypto'
import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'

import { composeArgs } from './config'

type Kind = 'docs' | 'grist'

const kinds = {
  docs: { mime: 'application/vnd.twake.docs', name: 'Test document.docs-note' },
  grist: { mime: 'application/vnd.twake.grist', name: 'Test document.grist' }
} as const

export const startPointerTestApp = async (
  kind: Kind
): Promise<{
  url: string
  close: () => Promise<void>
}> => {
  const documents = new Set<string>()
  const server: Server = createServer((request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://localhost')
      const creating =
        kind === 'docs'
          ? url.pathname === '/docs/new/'
          : url.pathname === '/twake/new'
      if (creating) {
        const instance = url.searchParams.get('instance')
        const dirId = url.searchParams.get('dir_id')
        if (!instance || !dirId) throw new Error('Missing Drive destination')
        const id = randomUUID()
        const payload = JSON.stringify({
          app: 'e2e-pointer-service',
          mime: kinds[kind].mime,
          items: [
            {
              op: 'ensure',
              instance,
              externalId: id,
              dirId,
              name: kinds[kind].name,
              role: 'owner',
              asOf: new Date().toISOString(),
              proof: id
            }
          ]
        })
        const result = execFileSync(
          'docker',
          composeArgs(
            'exec',
            '-T',
            'cozystack',
            'curl',
            '-fsS',
            '-u',
            'guest:guest',
            '-H',
            'content-type: application/json',
            '--data-binary',
            '@-',
            'http://localhost:15672/api/exchanges/%2F/drive/publish'
          ),
          {
            encoding: 'utf8',
            input: JSON.stringify({
              properties: { user_id: 'guest' },
              routing_key: 'drive.pointer.batch',
              payload,
              payload_encoding: 'string'
            })
          }
        )
        if (!(JSON.parse(result) as { routed: boolean }).routed)
          throw new Error('Pointer command was not routed')
        documents.add(id)
        response.writeHead(302, {
          Location: kind === 'docs' ? `/docs/${id}/` : `/twake/open/${id}`
        })
        response.end()
        return
      }
      const match = url.pathname.match(
        kind === 'docs' ? /^\/docs\/([^/]+)\/$/ : /^\/twake\/open\/([^/]+)$/
      )
      if (!match || !documents.has(match[1])) {
        response.writeHead(404).end()
        return
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      response.end(
        `<html><head><title>${kind} test app</title></head><body><h1>Test document</h1></body></html>`
      )
    } catch (error) {
      response.writeHead(500).end(String(error))
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = (server.address() as AddressInfo).port
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve()))
      )
  }
}
