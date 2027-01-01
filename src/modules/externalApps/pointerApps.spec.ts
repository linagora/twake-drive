import flag from 'cozy-flags'

import { docsng, gristng } from '../../../test/dummies/pointerAppManifests'

import { ROOT_DIR_ID } from '@/constants/config'
import {
  buildPointerURL,
  clientURLOf,
  creatablePointerApps,
  fillRoute,
  getProtectedPointerId,
  isPendingPointerCopy,
  normalizePointerApps,
  pointerAppOf,
  pointerOpenURLOf
} from '@/modules/externalApps/pointerApps'

jest.mock('cozy-flags', () => jest.fn())
const flagMock = flag as unknown as jest.Mock

const boards = {
  slug: 'boards',
  name: 'Boards',
  client_url_flag: 'boards.client-url',
  pointers: [
    {
      mime: 'application/vnd.example.board',
      open: '/b/{externalId}/',
      create: '/b/new/?instance={instance}&dir_id={dirId}'
    }
  ]
}
const viewer = {
  slug: 'viewer',
  pointers: [{ mime: 'application/vnd.example.view', open: '/v/{externalId}' }]
}

describe('pointerApps', () => {
  it('finds the app of a pointer by the mime type the manifest declares', () => {
    const file = {
      name: 'Plan',
      mime: 'application/vnd.example.board',
      metadata: { externalId: 'b1' }
    }
    expect(pointerAppOf({ apps: [viewer, boards], file })).toMatchObject({
      app: { slug: 'boards' }
    })
    expect(
      pointerAppOf({ apps: [viewer, boards], file: { ...file, metadata: {} } })
    ).toBeNull()
    expect(
      pointerAppOf({
        apps: [viewer, boards],
        file: { ...file, mime: 'text/plain' }
      })
    ).toBeNull()
    expect(pointerAppOf({ apps: null, file })).toBeNull()
  })

  it('keeps valid routes when other declarations are malformed', () => {
    flagMock.mockReturnValue('https://boards.example/workspace/')
    const route = boards.pointers[0]
    const apps = normalizePointerApps([
      null,
      { slug: 'invalid', pointers: {} },
      { ...boards, pointers: [null, { mime: 23 }, route] }
    ])
    const file = { mime: route.mime, metadata: { externalId: 'b 1' } }
    expect(pointerOpenURLOf({ apps, file })).toBe(
      'https://boards.example/workspace/b/b%201/'
    )
    expect(creatablePointerApps(apps).map(p => p.route.create)).toEqual([
      route.create
    ])
    expect(
      pointerAppOf({ apps, file: { ...file, metadata: { externalId: 42 } } })
    ).toBeNull()
  })

  it('opens the first usable route for the MIME within the sharing owner only', () => {
    flagMock.mockReturnValue('https://boards.example/workspace/')
    const mime = boards.pointers[0].mime
    const file = { mime, metadata: { externalId: 'b 1' } }
    const owner = {
      ...boards,
      pointers: [
        { mime, create: '/new' },
        { mime, open: '/../other' },
        ...viewer.pointers
      ]
    }
    expect(pointerOpenURLOf({ apps: [owner], file })).toBeNull()

    const withOpenRoutes = {
      ...owner,
      pointers: [
        ...owner.pointers,
        { mime, open: '/documents/{externalId}' },
        { mime, open: '/archive/{externalId}' }
      ]
    }
    expect(pointerOpenURLOf({ apps: [withOpenRoutes], file })).toBe(
      'https://boards.example/workspace/documents/b%201'
    )
    expect(
      creatablePointerApps([withOpenRoutes]).map(p => p.route.create)
    ).toEqual(['/new'])
  })

  it.each([false, true])(
    'rejects competing app claims even with an invalid route (reverse: %s)',
    reverse => {
      flagMock.mockReturnValue('https://boards.example/workspace/')
      const mime = boards.pointers[0].mime
      const other = {
        slug: 'other',
        pointers: [{ mime, open: '//other.example', create: 42 }]
      }
      const apps = normalizePointerApps(
        reverse ? [other, boards] : [boards, other]
      )
      const file = { mime, metadata: { externalId: 'b1' } }

      expect(pointerAppOf({ apps, file })).toBe('ambiguous')
      expect(pointerOpenURLOf({ apps, file })).toBeNull()
      expect(creatablePointerApps(apps)).toEqual([])
      expect(pointerAppOf({ apps, file: { mime } })).toBeNull()
    }
  )

  it('keeps the share owner without offering malformed navigation routes', () => {
    const mime = boards.pointers[0].mime
    const apps = normalizePointerApps([
      { ...boards, pointers: [{ mime, open: 42, create: 'not/a/path' }] }
    ])
    const file = { mime, metadata: { externalId: 'b1' } }
    expect(pointerAppOf({ apps, file })).toMatchObject({
      app: { slug: 'boards' }
    })
    expect(pointerOpenURLOf({ apps, file })).toBeNull()
    expect(creatablePointerApps(apps)).toEqual([])
  })

  it.each([
    'not a URL',
    'file:///apps/boards',
    'https://boards.example/workspace?view=1'
  ])('does not open a document with an invalid client base %s', value => {
    flagMock.mockReturnValue(value)
    expect(
      pointerOpenURLOf({
        apps: [boards],
        file: {
          mime: boards.pointers[0].mime,
          metadata: { externalId: 'b1' }
        }
      })
    ).toBeNull()
  })

  it('fills the paths of the manifest, each value encoded', () => {
    expect(
      fillRoute(boards.pointers[0].create, {
        instance: 'alice.example:8080',
        dirId: 'f 1'
      })
    ).toBe('/b/new/?instance=alice.example%3A8080&dir_id=f%201')
    expect(fillRoute('/b/{externalId}/{other}', { externalId: 'b1' })).toBe(
      '/b/b1/{other}'
    )
  })

  it.each(['.', '..'])('rejects the protected ID %s', externalId => {
    expect(
      getProtectedPointerId({
        mime: gristng.pointers[0].mime,
        pointer: { externalId }
      })
    ).toBeNull()
  })

  it.each([
    ['a document ID', 'source', true],
    ['another value', 42, false],
    ['an empty string', '', false],
    ['no value', undefined, false]
  ])('tells a pending copy by %s in copyOf', (_, copyOf, expected) => {
    flagMock.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const file = {
      _type: 'io.cozy.files',
      pointer: { externalId: 'source', copyOf }
    }

    expect(isPendingPointerCopy(file)).toBe(expected)
  })

  it('knows no pending copy with drive.docs-v2.enabled off', () => {
    flagMock.mockImplementation(() => false)

    expect(
      isPendingPointerCopy({
        _type: 'io.cozy.files',
        pointer: { externalId: 'source', copyOf: 'source' }
      })
    ).toBe(false)
  })

  it('hands out no ID for a pending copy', () => {
    expect(
      getProtectedPointerId({
        mime: gristng.pointers[0].mime,
        pointer: { externalId: 'source', copyOf: 'source' }
      })
    ).toBeNull()
  })

  it.each([
    ['in the Bin', true, false],
    ['outside the Bin', false, true]
  ])('tells whether a waiting copy %s is pending', (_, trashed, expected) => {
    flagMock.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const pointer = { externalId: 'source', copyOf: 'source' }
    const file = { _type: 'io.cozy.files', trashed, pointer }

    expect(isPendingPointerCopy(file)).toBe(expected)
    expect(
      getProtectedPointerId({ mime: gristng.pointers[0].mime, pointer })
    ).toBeNull()
  })

  it('reads a copy taken in from a row that still has its old copyOf', () => {
    flagMock.mockImplementation(name => name === 'drive.docs-v2.enabled')
    // The take-in drops copyOf, which the store keeps when it merges the update
    const pointer = {
      ...{ externalId: 'source', copyOf: 'source' },
      ...{ externalId: 'own' }
    }

    expect(isPendingPointerCopy({ _type: 'io.cozy.files', pointer })).toBe(
      false
    )
    expect(
      getProtectedPointerId({ mime: gristng.pointers[0].mime, pointer })
    ).toBe('own')
  })

  it('lists the apps that create documents', () => {
    expect(creatablePointerApps([viewer, boards]).map(p => p.app.slug)).toEqual(
      ['boards']
    )
  })

  it.each([
    {
      manifest: docsng,
      clientURL: 'https://docs.example',
      path: '/docs/new/',
      dirId: ROOT_DIR_ID
    },
    {
      manifest: gristng,
      clientURL: 'https://grist.example',
      path: '/twake-ui/new',
      dirId: 'folder-42'
    }
  ])(
    'builds the creation URL for $manifest.slug in its destination folder',
    ({ manifest, clientURL, path, dirId }) => {
      flagMock.mockImplementation((name: string) =>
        name === manifest.client_url_flag ? clientURL : false
      )
      const entries = creatablePointerApps(
        normalizePointerApps([docsng, gristng])
      )
      const entry = entries.find(({ app }) => app.slug === manifest.slug)
      const href = entry?.route.create
        ? buildPointerURL({
            app: entry.app,
            path: entry.route.create,
            values: {
              instance: 'alice.example:8080',
              dirId
            }
          })
        : null

      expect(href).toBe(
        `${clientURL}${path}?instance=alice.example%3A8080&dir_id=${dirId}`
      )
    }
  )

  it('keeps Docs creation when only the Grist MIME claim is ambiguous', () => {
    const competingApp = {
      slug: 'other',
      pointers: [{ mime: gristng.pointers[0].mime }]
    }
    const entries = creatablePointerApps(
      normalizePointerApps([docsng, gristng, competingApp])
    )

    expect(entries.map(p => p.app.slug)).toEqual(['docsng'])
  })

  it('reads the client URL from the flag the manifest names', () => {
    flagMock.mockReturnValue('https://boards.example/')
    expect(clientURLOf(boards)).toBe('https://boards.example')
    expect(flagMock).toHaveBeenCalledWith('boards.client-url')

    flagMock.mockReturnValue(null)
    expect(clientURLOf(boards)).toBeNull()
    expect(clientURLOf(viewer)).toBeNull()
  })

  it('opens a pointer at the open path of its app, on its client URL', () => {
    const file = {
      mime: 'application/vnd.example.board',
      metadata: { externalId: 'b 1' }
    }
    flagMock.mockReturnValue('https://boards.example/')
    expect(pointerOpenURLOf({ apps: [boards], file })).toBe(
      'https://boards.example/b/b%201/'
    )

    flagMock.mockReturnValue(null)
    expect(pointerOpenURLOf({ apps: [boards], file })).toBeNull()
    expect(
      pointerOpenURLOf({ apps: [boards], file: { ...file, metadata: {} } })
    ).toBeNull()
  })
})
