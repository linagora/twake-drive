import { renderHook } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import type { IOCozyFile } from 'cozy-client/types/types'

import { computeIsSharingsOwner, useFileLink } from './useFileLink'

import flag from 'cozy-flags'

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
jest.mock('@/modules/public/PublicProvider', () => ({
  usePublicContext: jest.fn(() => ({ isPublic: false }))
}))
jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: jest.fn(() => ({ apps: [], loaded: true }))
}))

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
  const pointer = {
    _id: 'pointer',
    _type: 'io.cozy.files',
    type: 'file',
    name: 'Plan.board',
    dir_id: 'io.cozy.files.root-dir',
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

  const renderLink = (): ReturnType<typeof useFileLink> =>
    renderHook(() => useFileLink(pointer), {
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

  it('links the pointer as a file when Drive knows no pointer, as with drive.docs-v2.enabled off', () => {
    usePointerAppsMock.mockReturnValue({ apps: [], loaded: true })

    const { link } = renderLink()

    expect(link.href).not.toContain('boards.example')
    expect(link.app).toBe('drive')
  })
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
  const docs = {
    _id: 'docs',
    _type: 'io.cozy.files',
    type: 'file',
    name: 'Plan.docs-note',
    dir_id: 'io.cozy.files.root-dir',
    mime: 'application/vnd.twake.docs',
    metadata: { externalId: 'd1' }
  }
  const usePointerAppsMock = usePointerApps as jest.Mock
  const flagMock = flag as unknown as jest.Mock

  const renderLink = (): ReturnType<typeof useFileLink> =>
    renderHook(() => useFileLink(docs), {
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

  it('keeps the link to the docs app with drive.docs-v2.enabled off', () => {
    const { link } = renderLink()

    expect(link.href).toContain('#/bridge/docs/d1')
    expect(link.unavailable).toBe(false)
  })
})
