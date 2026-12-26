import { act, renderHook, type RenderHookResult } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'

import CozyClient from 'cozy-client'
import type { IOCozyFile, NextcloudFile } from 'cozy-client/types/types'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'

import { docsng, gristng } from '../../../../test/dummies/pointerAppManifests'
import { PersonalFolderContext } from './PersonalFolderContext'
import { computeIsSharingsOwner, useFileLink } from './useFileLink'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import { useFetchLoadedSharingContext } from '@/lib/LoadedSharingContext'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { PublicProvider } from '@/modules/public/PublicProvider'
import { buildDriveQuery } from '@/queries'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  __esModule: true,
  useClient: jest.fn(() => ({
    getStackClient: (): { uri: string } => ({
      uri: 'http://cozy.localhost:8080'
    }),
    getInstanceOptions: (): { subdomain: string } => ({ subdomain: 'nested' })
  }))
}))
jest.mock('cozy-sharing', () => ({ useSharingContext: jest.fn() }))
jest.mock('@/lib/LoadedSharingContext', () => ({
  useFetchLoadedSharingContext: jest.fn()
}))
const showAlert = jest.fn()
jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: (): { showAlert: jest.Mock } => ({ showAlert })
}))
jest.mock('twake-i18n', () => ({
  useI18n: (): { t: (key: string) => string } => ({
    t: (key: string): string => key
  })
}))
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

describe('useFileLink on a protected pointer', () => {
  const externalId = '20288689-db7a-4f26-80ae-9362779a4d5f'
  const metadata = { externalId: 'a120f756-ba48-45d0-81d0-ad28d9bce3f6' }
  const mime = docsng.pointers[0].mime
  const folderPath = '/folder/folder-id'
  const clientUrl = 'https://docs.example'
  const gristUrl = 'https://grist.example'
  const gristId = '01Grist team plan'
  const gristFile = {
    ...cozyFile,
    _id: 'grist-file',
    name: 'Budget.grist',
    mime: gristng.pointers[0].mime,
    dir_id: 'folder-id',
    metadata,
    pointer: { externalId: gristId, asOf: '2026-01-01T00:00:00Z' }
  }
  const docs: IOCozyFile = {
    ...cozyFile,
    _id: 'drive-file',
    name: 'Plan.docs-note',
    dir_id: 'folder-id',
    mime
  }
  const pointer = { externalId }
  const pointerFile = { ...docs, pointer, metadata }
  const flagMock = jest.mocked(flag)
  const usePointerAppsMock = jest.mocked(usePointerApps)
  const sharingContextMock = useSharingContext as jest.Mock

  const renderLink = ({
    file = pointerFile,
    pathname = folderPath,
    isPublic = false,
    fromFolderRow = true,
    personalFolderId = 'folder-id'
  }: {
    file?: IOCozyFile & { driveId?: string; pointer?: unknown }
    pathname?: string
    isPublic?: boolean
    fromFolderRow?: boolean
    personalFolderId?: string | null
  } = {}): ReturnType<typeof useFileLink>['link'] =>
    renderFileLink({
      file,
      pathname,
      isPublic,
      fromFolderRow,
      personalFolderId
    }).result.current.link

  const renderFileLink = ({
    file = pointerFile,
    pathname = folderPath,
    isPublic = false,
    fromFolderRow = true,
    personalFolderId = 'folder-id'
  }: {
    file?: IOCozyFile & { driveId?: string; pointer?: unknown }
    pathname?: string
    isPublic?: boolean
    fromFolderRow?: boolean
    personalFolderId?: string | null
  } = {}): RenderHookResult<ReturnType<typeof useFileLink>, unknown> =>
    renderHook(() => useFileLink(file, { fromFolderRow }), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <MemoryRouter future={ROUTER_FUTURE_FLAGS} initialEntries={[pathname]}>
          <PublicProvider isPublic={isPublic}>
            <PersonalFolderContext.Provider value={personalFolderId}>
              <Routes>
                <Route path="/folder/:folderId" element={children} />
                <Route
                  path="/sharings/with-me/folder/:folderId"
                  element={children}
                />
                <Route
                  path="/shareddrive/:driveId/:folderId"
                  element={children}
                />
                <Route
                  path="/sharings/:tab/shareddrive/:driveId/:folderId"
                  element={children}
                />
                <Route
                  path="/embed/sharings/:driveId/:folderId"
                  element={children}
                />
                <Route
                  path="/recent/shareddrive/:driveId/:folderId/move"
                  element={children}
                />
              </Routes>
            </PersonalFolderContext.Provider>
          </PublicProvider>
        </MemoryRouter>
      )
    })

  const expectUnavailableInDrive = (
    link: ReturnType<typeof useFileLink>['link']
  ): void => {
    expect(link.app).toBe('drive')
    expect(link.unavailable).toBe(true)
    expect(link.to.pathname).toBe(folderPath)
    expect(new URL(link.href).hash).toBe(`#${folderPath}`)
  }

  beforeEach(() => {
    sharingContextMock.mockReturnValue({
      allLoaded: true,
      isOwner: () => true
    })
    flagMock.mockImplementation((name: string) => {
      if (name === docsng.client_url_flag) return clientUrl
      if (name === gristng.client_url_flag) return gristUrl
      return name === 'drive.docs-v2.enabled'
    })
    usePointerAppsMock.mockReturnValue({
      apps: [docsng, gristng],
      loaded: true,
      failed: false
    })
  })

  afterEach(() => {
    sharingContextMock.mockReset()
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
  })

  it.each([pointerFile, gristFile])(
    'refuses both IDs when the MIME for $name is ambiguous',
    file => {
      usePointerAppsMock.mockReturnValue({
        apps: [
          docsng,
          gristng,
          { slug: 'other', pointers: [{ mime: file.mime }] }
        ],
        loaded: true,
        failed: false
      })

      expectUnavailableInDrive(renderLink({ file }))
    }
  )

  it.each(['absent', 'conflicting'])(
    'opens the protected UUID when ordinary metadata is %s',
    ordinaryMetadata => {
      const file = { ...pointerFile }
      if (ordinaryMetadata === 'absent') {
        Reflect.deleteProperty(file, 'metadata')
      }
      const link = renderLink({ file })

      expect(link.href).toBe(`${clientUrl}/docs/${externalId}/`)
      expect(link.app).toBe('docsng')
      expect(link.unavailable).toBe(false)
    }
  )

  it.each([null, 'not-a-uuid'])(
    'does not fall back to ordinary metadata for protected ID %p',
    externalId => {
      const file = { ...pointerFile, pointer: { externalId } }

      expectUnavailableInDrive(renderLink({ file }))
    }
  )

  it('stays in Drive when the manifest route is unusable, even with ordinary metadata', () => {
    usePointerAppsMock.mockReturnValue({
      apps: [{ ...docsng, pointers: [{ mime, create: '/docs/new/' }] }],
      loaded: true,
      failed: false
    })

    expectUnavailableInDrive(renderLink())
  })

  it('stays in Drive when the manifest client URL is unusable, even with ordinary metadata', () => {
    flagMock.mockImplementation((name: string) =>
      name === docsng.client_url_flag
        ? 'not a URL'
        : name === 'drive.docs-v2.enabled'
    )

    expectUnavailableInDrive(renderLink())
  })

  it('keeps the legacy link with the flag off', () => {
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })

    const link = renderLink()

    expect(new URL(link.href).hash).toBe(`#/bridge/docs/${metadata.externalId}`)
    expect(link.unavailable).toBe(false)
  })

  it('opens a historical document with no protected pointer via ordinary metadata', () => {
    const file = { ...docs, metadata }

    expect(renderLink({ file }).href).toBe(
      `${clientUrl}/docs/${metadata.externalId}/`
    )
  })

  it.each<[string, NonNullable<Parameters<typeof renderLink>[0]>]>([
    ['a public folder', { isPublic: true }],
    ['a non-row link from the personal folder', { fromFolderRow: false }],
    ['a row outside its actual folder', { pathname: '/folder/other-id' }],
    [
      'a folder with no confirmed personal ancestry',
      { personalFolderId: null }
    ],
    ['a stale personal folder context', { personalFolderId: 'old-folder' }],
    [
      'a shared-drive file in a folder route',
      { file: { ...pointerFile, driveId: 'shared-drive' } }
    ],
    [
      'the shared-with-me route',
      { pathname: '/sharings/with-me/folder/folder-id' }
    ]
  ])('does not open either UUID for %s', (_, options) => {
    const link = renderLink(options)

    expect(link.app).toBe('drive')
    expect(link.unavailable).toBe(true)
    expect(link.to.pathname).toBe(options.pathname ?? folderPath)
    expect(new URL(link.href).hash).not.toContain(metadata.externalId)
  })

  describe('in a shared drive', () => {
    const drivePath = '/shareddrive/shared-drive/folder-id'
    const inDrive = <T extends IOCozyFile>(
      file: T
    ): T & { driveId: string } => ({ ...file, driveId: 'shared-drive' })

    beforeEach(() => {
      sharingContextMock.mockReturnValue({
        allLoaded: true,
        isOwner: () => false
      })
    })

    it.each([
      ['Docs', pointerFile, `${clientUrl}/docs/${externalId}/`],
      ['Grist', gristFile, `${gristUrl}/doc/01Grist%20team%20plan`]
    ])(
      'opens a %s pointer for a member from a row of the browsed drive folder',
      (_, file, href) => {
        const link = renderLink({
          file: inDrive(file),
          pathname: drivePath,
          personalFolderId: null
        })

        expect(link.href).toBe(href)
        expect(link.unavailable).toBe(false)
      }
    )

    // In the Space frame, only a link targeting a new tab keeps Drive in place
    it.each([
      [drivePath, false],
      ['/sharings/drives/shareddrive/shared-drive/folder-id', false],
      ['/embed/sharings/shared-drive/folder-id', true]
    ])(
      'opens the protected ID from the drive folder route %s',
      (pathname, openInNewTab) => {
        const link = renderLink({ file: inDrive(pointerFile), pathname })

        expect(link.href).toBe(`${clientUrl}/docs/${externalId}/`)
        expect(link.unavailable).toBe(false)
        expect(link.openInNewTab).toBe(openInNewTab)
      }
    )

    it.each<[string, NonNullable<Parameters<typeof renderLink>[0]>]>([
      ['a row of another drive', { pathname: '/shareddrive/other/folder-id' }],
      [
        'a row outside the browsed folder',
        { pathname: '/shareddrive/shared-drive/other' }
      ],
      ['a non-row link', { pathname: drivePath, fromFolderRow: false }],
      ['a public view', { pathname: drivePath, isPublic: true }],
      ['a file outside any drive', { pathname: drivePath, file: pointerFile }],
      [
        'a Recents row behind the move modal of that folder',
        { pathname: '/recent/shareddrive/shared-drive/folder-id/move' }
      ]
    ])('does not open the protected ID for %s', (_, options) => {
      const link = renderLink({ file: inDrive(pointerFile), ...options })

      expect(link.app).toBe('drive')
      expect(link.unavailable).toBe(true)
      expect(new URL(link.href).hash).not.toContain(externalId)
    })
  })

  it.each(['folder-id', 'drive-file'])(
    'does not open a received share %s via a personal-looking route',
    receivedId => {
      sharingContextMock.mockReturnValue({
        allLoaded: true,
        isOwner: (id: string) => id !== receivedId
      })
      expectUnavailableInDrive(renderLink())
    }
  )

  // Decision of 2026-12-22: nothing opens before the sharing data is loaded
  it('hands nothing over until ownership data is loaded', () => {
    sharingContextMock.mockReturnValue({
      allLoaded: false,
      isOwner: () => true
    })

    const link = renderLink()

    expect(link.isPending).toBe(true)
    expect(link.app).toBe('drive')
    expect(new URL(link.href).hash).toBe(`#${folderPath}`)
  })

  it('opens the opaque Grist ID from an eligible row, not a non-row link', () => {
    const link = renderLink({ file: gristFile })

    expect(link.href).toBe(`${gristUrl}/doc/01Grist%20team%20plan`)
    expect(link.app).toBe('gristng')
    expect(link.unavailable).toBe(false)
    expectUnavailableInDrive(
      renderLink({ file: gristFile, fromFolderRow: false })
    )
  })

  it.each([
    null,
    undefined,
    [],
    {},
    { externalId: 42 },
    { externalId: '' },
    { externalId: ' padded ID ' }
  ])(
    'does not fall back for a malformed protected Grist pointer %p',
    pointer => {
      expectUnavailableInDrive(renderLink({ file: { ...gristFile, pointer } }))
    }
  )

  it('keeps an unknown protected MIME in Drive even with ordinary metadata', () => {
    const file = { ...gristFile, mime: 'application/vnd.example.unknown' }

    expectUnavailableInDrive(renderLink({ file }))
  })

  it('keeps a protected pointer in Drive with no catalogue', () => {
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: false,
      failed: true
    })

    expectUnavailableInDrive(renderLink({ file: gristFile }))
  })

  it('keeps the Drive preview for an ordinary file with the flag on', () => {
    const link = renderLink({ file: { ...cozyFile, dir_id: 'folder-id' } })

    expect(link.app).toBe('drive')
    expect(link.to.pathname).toBe(`${folderPath}/file/${cozyFile._id}`)
    expect(link.unavailable).toBe(false)
  })

  it('keeps the historical Grist bridge with the flag off', () => {
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })

    const link = renderLink({ file: gristFile })

    expect(link.app).toBe('grist')
    expect(link.to.pathname).toBe(`/bridge/grist/${metadata.externalId}`)
    expect(link.unavailable).toBe(false)
  })

  describe('on a copy waiting for its document', () => {
    const copy = {
      ...pointerFile,
      pointer: { externalId, copyOf: externalId }
    }
    const drivePath = '/shareddrive/shared-drive/folder-id'

    it.each<[string, string, string | undefined]>([
      ['the own personal folder', folderPath, undefined],
      ['a shared drive', drivePath, 'shared-drive'],
      ['a Space', '/embed/sharings/shared-drive/folder-id', 'shared-drive']
    ])('says so and opens nothing from a row of %s', (_, pathname, driveId) => {
      const openWindow = jest.spyOn(window, 'open').mockReturnValue(null)
      openWindow.mockClear()
      showAlert.mockClear()
      const { href: location } = window.location
      const { result } = renderFileLink({
        file: { ...copy, driveId },
        pathname
      })

      expect(result.current.link.unavailable).toBe(true)
      expect(result.current.link.openInNewTab).toBe(false)
      expect(result.current.link.href).not.toContain(externalId)
      for (const ctrlKey of [false, true]) {
        act(() => {
          result.current.openLink({ ctrlKey } as React.MouseEvent<HTMLElement>)
        })
      }

      expect(showAlert.mock.calls).toEqual(
        Array(2).fill([
          { message: 'Files.pointer.copying', severity: 'secondary' }
        ])
      )
      expect(openWindow).not.toHaveBeenCalled()
      expect(window.location.href).toBe(location)
    })

    it('answers at once on a shared drive row while the catalogue loads', () => {
      usePointerAppsMock.mockReturnValue({
        apps: [],
        loaded: false,
        failed: false
      })

      const link = renderLink({
        file: { ...copy, driveId: 'shared-drive' },
        pathname: drivePath
      })

      expect(link.isPending).toBe(false)
      expect(link.unavailable).toBe(true)
    })

    it('answers at once while the catalogue and the sharing data load', () => {
      sharingContextMock.mockReturnValue({
        allLoaded: false,
        isOwner: () => true
      })
      usePointerAppsMock.mockReturnValue({
        apps: [],
        loaded: false,
        failed: false
      })

      const link = renderLink({ file: copy })

      expect(link.isPending).toBe(false)
      expect(link.unavailable).toBe(true)
    })

    it('says a copy in the Bin is not available, and opens nothing', () => {
      const openWindow = jest.spyOn(window, 'open').mockReturnValue(null)
      openWindow.mockClear()
      showAlert.mockClear()
      const { result } = renderFileLink({ file: { ...copy, trashed: true } })

      act(() => {
        result.current.openLink({} as React.MouseEvent<HTMLElement>)
      })

      expect(showAlert).toHaveBeenCalledWith({
        message: 'FileOpenerExternal.unavailable',
        severity: 'secondary'
      })
      expect(openWindow).not.toHaveBeenCalled()
    })

    it('opens its own document once taken in, copyOf still merged in', () => {
      const own = '6f1c2b9e-4a7d-4c1b-9d3e-2f5a8b0c7e14'
      const link = renderLink({
        file: { ...copy, pointer: { ...copy.pointer, externalId: own } }
      })

      expect(link.unavailable).toBe(false)
      expect(link.href).toContain(own)
      expect(link.href).not.toContain(externalId)
    })
  })

  it('opens the protected ID from a fresh SDK folder row and distinguishes a cached merge', async () => {
    const { _id, _rev, _type, pointer, ...legacyAttributes } = gristFile
    const { definition, options } = buildDriveQuery({
      currentFolderId: legacyAttributes.dir_id,
      type: 'file',
      sortAttribute: 'name',
      sortOrder: 'asc'
    })
    const { as: alias } = options
    if (!alias) throw new Error('Expected a folder listing alias')
    const uri = 'https://stack.example'
    const client = new CozyClient({ uri })
    let attributes: typeof legacyAttributes & { pointer?: typeof pointer } = {
      ...legacyAttributes,
      pointer
    }
    let rev = _rev
    const originalFetch = global.fetch
    global.fetch = (input, init): Promise<Response> => {
      expect(input).toBe(`${uri}/files/_find`)
      if (init?.method !== 'POST' || typeof init.body !== 'string')
        throw new Error('Expected a folder listing request')
      expect(JSON.parse(init.body)).not.toHaveProperty('fields')
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: [{ id: _id, type: _type, attributes, meta: { rev } }],
            meta: { count: 1 }
          }),
          { headers: { 'Content-Type': 'application/vnd.api+json' } }
        )
      )
    }

    const load = async (client: CozyClient): Promise<IOCozyFile> => {
      const { data } = (await client.query(definition(), {
        ...options,
        fetchPolicy: () => true
      })) as { data: IOCozyFile[] }
      return data[0]
    }
    const getRow = (client: CozyClient): IOCozyFile =>
      (client.getQueryFromState(alias) as { data: IOCozyFile[] }).data[0]

    try {
      const fresh = await load(client)
      expect(fresh).toMatchObject({ _id, _type, pointer, metadata })
      expect(renderLink({ file: getRow(client) }).href).toBe(
        `${gristUrl}/doc/01Grist%20team%20plan`
      )

      attributes = legacyAttributes
      rev = '2-legacy'
      const latest = await load(client)
      expect(latest).toMatchObject({ _rev: rev, metadata })
      expect(latest).not.toHaveProperty('pointer')
      expect(getRow(client)).toMatchObject({ _rev: rev, pointer, metadata })
      expect(renderLink({ file: getRow(client) }).href).toBe(
        `${gristUrl}/doc/01Grist%20team%20plan`
      )

      const freshClient = new CozyClient({ uri })
      expect(await load(freshClient)).not.toHaveProperty('pointer')
      const legacyRow = getRow(freshClient)
      expect(legacyRow).not.toHaveProperty('pointer')
      expect(renderLink({ file: legacyRow, fromFolderRow: false }).href).toBe(
        `${gristUrl}/doc/${metadata.externalId}`
      )
    } finally {
      global.fetch = originalFetch
    }
  })
})

// Review of linagora/twake-drive#4752: a click made before the app catalogue
// has loaded waits for it instead of reporting the document as unavailable
describe('useFileLink while the app catalogue loads', () => {
  const externalId = '20288689-db7a-4f26-80ae-9362779a4d5f'
  const docs: IOCozyFile = {
    ...cozyFile,
    _id: 'docs',
    name: 'Plan.docs-note',
    mime: docsng.pointers[0].mime,
    dir_id: 'folder-id',
    metadata: { externalId }
  }
  const protectedDocs = { ...docs, metadata: {}, pointer: { externalId } }
  const loading = { apps: [], loaded: false, failed: false }
  const loaded = { apps: [docsng], loaded: true, failed: false }
  const ctrlClick = { ctrlKey: true } as React.MouseEvent<HTMLElement>
  const usePointerAppsMock = jest.mocked(usePointerApps)
  const flagMock = jest.mocked(flag)
  const openWindow = jest.spyOn(window, 'open')
  let goTo: ReturnType<typeof useNavigate>
  // PersonalFolderProvider names no folder until the sharing data is there
  let personalFolderId: string | null

  const renderLink = (
    file: IOCozyFile
  ): RenderHookResult<ReturnType<typeof useFileLink>, unknown> =>
    renderHook(
      () => {
        goTo = useNavigate()
        return useFileLink(file, { fromFolderRow: true })
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <MemoryRouter
            future={ROUTER_FUTURE_FLAGS}
            initialEntries={['/folder/folder-id']}
          >
            <PersonalFolderContext.Provider value={personalFolderId}>
              <Routes>
                <Route path="/folder/:folderId" element={children} />
              </Routes>
            </PersonalFolderContext.Provider>
          </MemoryRouter>
        )
      }
    )

  beforeEach(() => {
    personalFolderId = 'folder-id'
    openWindow.mockImplementation(() => null)
    ;(useSharingContext as jest.Mock).mockReturnValue({
      allLoaded: true,
      isOwner: () => true
    })
    flagMock.mockImplementation((name: string) =>
      name === docsng.client_url_flag
        ? 'https://docs.example'
        : name === 'drive.docs-v2.enabled'
    )
    usePointerAppsMock.mockReturnValue(loading)
  })

  afterEach(() => {
    openWindow.mockReset()
    flagMock.mockImplementation(() => false)
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
  })

  it.each([
    ['Docs file', docs],
    ['protected pointer', protectedDocs]
  ])('opens a %s clicked early once the catalogue is there', (_, file) => {
    const { result, rerender } = renderLink(file)

    expect(result.current.link.isPending).toBe(true)
    expect(result.current.link.unavailable).toBe(false)
    expect(result.current.link.href).not.toContain('/bridge/docs')
    act(() => result.current.openLink(ctrlClick))
    expect(openWindow).not.toHaveBeenCalled()

    usePointerAppsMock.mockReturnValue(loaded)
    rerender()

    expect(openWindow).toHaveBeenCalledTimes(1)
    expect(openWindow).toHaveBeenCalledWith(
      `https://docs.example/docs/${externalId}/`,
      '_blank',
      'noopener,noreferrer'
    )
  })

  // Review of #4752: a click that comes too early must not report a document
  // that opens a moment later as unavailable
  it('opens a protected pointer clicked before the sharing data is there', () => {
    personalFolderId = null
    jest.mocked(useSharingContext as jest.Mock).mockReturnValue({
      allLoaded: false,
      isOwner: () => false
    })
    const { result, rerender } = renderLink(protectedDocs)

    expect(result.current.link.unavailable).toBe(false)
    act(() => result.current.openLink(ctrlClick))

    personalFolderId = 'folder-id'
    ;(useSharingContext as jest.Mock).mockReturnValue({
      allLoaded: true,
      isOwner: () => true
    })
    rerender()
    usePointerAppsMock.mockReturnValue(loaded)
    rerender()

    expect(openWindow).toHaveBeenCalledWith(
      `https://docs.example/docs/${externalId}/`,
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('says a protected pointer is unavailable when the sharing data fails to load', async () => {
    personalFolderId = null
    ;(useSharingContext as jest.Mock).mockReturnValue({
      allLoaded: false,
      isOwner: () => false
    })
    jest
      .mocked(useFetchLoadedSharingContext)
      .mockReturnValue(() => Promise.reject(new Error('No sharings')))
    const { result } = renderLink(protectedDocs)

    await act(() => {
      result.current.openLink(ctrlClick)
      return Promise.resolve()
    })

    expect(showAlert).toHaveBeenCalledWith({
      message: 'FileOpenerExternal.unavailable',
      severity: 'secondary'
    })
  })

  it('drops the early click of a user who moved elsewhere', () => {
    const { result, rerender } = renderLink(docs)
    act(() => result.current.openLink(ctrlClick))
    act(() => goTo('/folder/other-folder'))

    usePointerAppsMock.mockReturnValue(loaded)
    rerender()

    expect(openWindow).not.toHaveBeenCalled()
  })
})
