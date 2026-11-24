import { renderHook } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import type { IOCozyFile, NextcloudFile } from 'cozy-client/types/types'
import flag from 'cozy-flags'

import { computeIsSharingsOwner, useFileLink } from './useFileLink'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: jest.fn(() => ({
    getStackClient: (): { uri: string } => ({
      uri: 'http://cozy.localhost:8080'
    }),
    getInstanceOptions: (): { subdomain: string } => ({ subdomain: 'nested' })
  }))
}))
jest.mock('cozy-sharing', () => ({ useSharingContext: jest.fn() }))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: jest.fn(() => ({ isDesktop: true }))
}))
jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: jest.fn(() => ({ apps: [], loaded: true }))
}))

const cozyFile: IOCozyFile = {
  _id: 'file-1',
  _rev: '1-abc',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'file.txt',
  dir_id: 'io.cozy.files.root-dir',
  mime: 'text/plain',
  metadata: {},
  class: 'text',
  executable: false,
  encrypted: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  size: 0,
  trashed: false
}

describe('useFileLink with forceFolderPath', () => {
  const folder = {
    _id: 'folder-1',
    _type: 'io.cozy.files',
    type: 'directory',
    name: 'Folder',
    dir_id: 'io.cozy.files.root-dir'
  } as IOCozyFile

  it.each([
    '/folder/io.cozy.files.root-dir',
    '/recent',
    '/sharings/with-me',
    '/sharings/by-me',
    '/sharings/with-me/folder/shared-folder-1'
  ])('links a folder to /folder/:id from %s', pathname => {
    const { result } = renderHook(
      () => useFileLink(folder, { forceFolderPath: true }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <MemoryRouter
            future={ROUTER_FUTURE_FLAGS}
            initialEntries={[pathname]}
          >
            {children}
          </MemoryRouter>
        )
      }
    )

    expect(result.current.link.to.pathname).toBe('/folder/folder-1')
  })
})

describe('useFileLink on a pointer file', () => {
  const pointer: IOCozyFile = {
    ...cozyFile,
    _id: 'pointer',
    name: 'Plan.board',
    mime: 'application/vnd.example.board',
    metadata: { externalId: 'b1' }
  }
  const boards = {
    slug: 'boards',
    client_url_flag: 'boards.client-url',
    pointers: [
      { mime: 'application/vnd.example.board', open: '/b/{externalId}/' }
    ]
  }
  const usePointerAppsMock = usePointerApps as jest.Mock
  const flagMock = flag as unknown as jest.Mock

  const renderLink = (file = pointer): ReturnType<typeof useFileLink> =>
    renderHook(() => useFileLink(file), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter
          future={ROUTER_FUTURE_FLAGS}
          initialEntries={['/folder/io.cozy.files.root-dir']}
        >
          {children}
        </MemoryRouter>
      )
    }).result.current

  beforeEach(() => {
    flagMock.mockImplementation((name: string) =>
      name === 'boards.client-url' ? 'https://boards.example' : false
    )
  })

  afterEach(() => {
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({ apps: [], loaded: true })
  })

  it('opens the pointer in its app when its app is known', () => {
    usePointerAppsMock.mockReturnValue({ apps: [boards], loaded: true })

    const { link } = renderLink()

    expect(link.href).toBe('https://boards.example/b/b1/')
    expect(link.app).toBe('boards')
  })

  it('offers no other destination for an ambiguous MIME claim', () => {
    const other = { slug: 'other', pointers: [{ mime: pointer.mime }] }
    usePointerAppsMock.mockReturnValue({ apps: [boards, other], loaded: true })

    const { link } = renderLink()

    expect(link.unavailable).toBe(true)
    expect(link.to.pathname).toBe('/folder/io.cozy.files.root-dir')
    expect(link.href).not.toContain('boards.example')
    expect(link.href).not.toContain('/bridge/')
  })

  it('still links an ordinary file of the same MIME to its Drive viewer', () => {
    const other = { slug: 'other', pointers: [{ mime: pointer.mime }] }
    usePointerAppsMock.mockReturnValue({ apps: [boards, other], loaded: true })

    const { link } = renderLink({ ...pointer, metadata: {} })

    expect(link.unavailable).toBe(false)
    expect(link.to.pathname).toBe('/file/pointer')
  })

  it('links the pointer as a file when Drive knows no pointer, as with drive.docs-v2.enabled off', () => {
    usePointerAppsMock.mockReturnValue({ apps: [], loaded: true })

    const { link } = renderLink()

    expect(link.href).not.toContain('boards.example')
    expect(link.app).toBe('drive')
  })
})

it('opens a Nextcloud file without Cozy metadata at its own URL', () => {
  const file: NextcloudFile = {
    _id: 'nextcloud-file',
    id: 'nextcloud-file',
    _type: 'io.cozy.remote.nextcloud.files',
    name: 'Report.pdf',
    path: '/Reports/Report.pdf',
    size: 1024,
    parentPath: '/Reports',
    type: 'file',
    updated_at: '2026-01-01T00:00:00.000Z',
    cozyMetadata: { sourceAccount: 'nextcloud-account' },
    links: {
      self: 'https://nextcloud.example/apps/files/files/123?dir=/Reports'
    }
  }
  const { result } = renderHook(() => useFileLink(file), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter future={ROUTER_FUTURE_FLAGS}>{children}</MemoryRouter>
    )
  })

  expect(result.current.link.href).toBe(file.links.self)
  expect(result.current.link.openInNewTab).toBe(true)
  expect(result.current.link.unavailable).toBe(false)
})

describe('computeIsSharingsOwner', () => {
  const ownerSharingContext = {
    allLoaded: true,
    byDocId: { 'file-1': {} },
    isOwner: jest.fn((docId: string) => docId === 'file-1')
  }

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('returns true for an owner shared document opened from a tab route', () => {
    expect(
      computeIsSharingsOwner({
        file: {
          _id: 'file-1',
          _type: 'io.cozy.files',
          type: 'file',
          name: 'file.pdf',
          dir_id: 'io.cozy.files.root-dir'
        } as IOCozyFile,
        pathname: '/sharings/by-me',
        isPublic: false,
        sharingContext: ownerSharingContext
      })
    ).toBe(true)
  })

  it('returns false for a document absent from byDocId', () => {
    expect(
      computeIsSharingsOwner({
        file: {
          _id: 'nested-file-1',
          _type: 'io.cozy.files',
          type: 'file',
          name: 'nested-file.pdf',
          dir_id: 'shared-folder-1'
        } as IOCozyFile,
        pathname: '/sharings/with-me/folder/shared-folder-1',
        isPublic: false,
        sharingContext: {
          allLoaded: true,
          byDocId: {},
          isOwner: jest.fn(() => true)
        }
      })
    ).toBe(false)
  })

  it('returns false while sharings are not loaded', () => {
    expect(
      computeIsSharingsOwner({
        file: {
          _id: 'file-1',
          _type: 'io.cozy.files',
          type: 'file',
          name: 'file.pdf',
          dir_id: 'io.cozy.files.root-dir'
        } as IOCozyFile,
        pathname: '/sharings/by-me',
        isPublic: false,
        sharingContext: {
          ...ownerSharingContext,
          allLoaded: false
        }
      })
    ).toBe(false)
  })

  it('returns false in public mode', () => {
    expect(
      computeIsSharingsOwner({
        file: {
          _id: 'file-1',
          _type: 'io.cozy.files',
          type: 'file',
          name: 'file.pdf',
          dir_id: 'io.cozy.files.root-dir'
        } as IOCozyFile,
        pathname: '/sharings/by-me',
        isPublic: true,
        sharingContext: ownerSharingContext
      })
    ).toBe(false)
  })
})

describe('useFileLink on a Docs file whose app is not known', () => {
  const docs: IOCozyFile = {
    ...cozyFile,
    _id: 'docs',
    name: 'Plan.docs-note',
    mime: 'application/vnd.twake.docs',
    metadata: { externalId: 'd1' }
  }
  const usePointerAppsMock = usePointerApps as jest.Mock
  const flagMock = flag as unknown as jest.Mock

  const renderLink = (file = docs): ReturnType<typeof useFileLink> =>
    renderHook(() => useFileLink(file), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter
          future={ROUTER_FUTURE_FLAGS}
          initialEntries={['/folder/io.cozy.files.root-dir']}
        >
          {children}
        </MemoryRouter>
      )
    }).result.current

  afterEach(() => {
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({ apps: [], loaded: true })
  })

  it.each([
    [
      'its catalog failed, as on a public page',
      { apps: [], loaded: false, failed: true }
    ],
    ['its catalog is loading', { apps: [], loaded: false, failed: false }],
    ['no installed app opens it', { apps: [], loaded: true, failed: false }]
  ])('never links to the docs app when %s', (_, pointerApps) => {
    flagMock.mockImplementation(
      (name: string) => name === 'drive.docs-v2.enabled'
    )
    usePointerAppsMock.mockReturnValue(pointerApps)

    const { link } = renderLink()

    expect(link.href).not.toContain('docs.cozy.localhost')
    expect(link.href).not.toContain('/bridge/docs')
    expect(link.to.pathname).not.toContain('/bridge/docs')
    expect(link.unavailable).toBe(true)
  })

  it('refuses a protected Docs row even with an ordinary ID and a usable app', () => {
    flagMock.mockImplementation((name: string) => {
      if (name === 'docs.client-url') return 'https://docs.example'
      return name === 'drive.docs-v2.enabled'
    })
    usePointerAppsMock.mockReturnValue({
      apps: [
        {
          slug: 'docsng',
          client_url_flag: 'docs.client-url',
          pointers: [{ mime: docs.mime, open: '/docs/{externalId}' }]
        }
      ],
      loaded: true
    })

    const file = { ...docs, pointer: { externalId: 'protected-id' } }
    const { link } = renderLink(file)

    expect(link.unavailable).toBe(true)
    expect(link.app).toBe('drive')
    expect(link.to.pathname).toBe('/')
    expect(link.href).not.toContain('docs.example')
    expect(link.href).not.toContain('/bridge/docs')
  })

  it('keeps the link to the docs app with drive.docs-v2.enabled off', () => {
    const { link } = renderLink()

    expect(link.href).toContain('#/bridge/docs/d1')
    expect(link.unavailable).toBe(false)
  })
})
