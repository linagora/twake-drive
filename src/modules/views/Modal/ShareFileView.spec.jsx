import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { hasQueryBeenLoaded, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { ShareModal } from 'cozy-sharing'

import { ShareFileView } from './ShareFileView'

import { SHARING_TAB_BY_ME, SHARING_TAB_WITH_ME } from '@/constants/config'

const mockNavigate = jest.fn()
const mockUseLocation = jest.fn()
const mockUseParams = jest.fn()

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
  useLocation: () => mockUseLocation(),
  useParams: () => mockUseParams()
}))

jest.mock('cozy-client', () => ({
  hasQueryBeenLoaded: jest.fn(),
  useQuery: jest.fn()
}))

jest.mock('cozy-flags', () => jest.fn())

jest.mock('cozy-sharing', () => ({
  ShareModal: jest.fn(({ onRevokeSuccess }) => (
    <button onClick={() => onRevokeSuccess({ id: 'file-id' })}>
      Revoke self
    </button>
  ))
}))

jest.mock('@/components/LoaderModal', () => ({
  LoaderModal: () => <div>Loading</div>
}))

jest.mock('@/modules/views/Modal/PointerShareDialog', () => ({
  PointerShareDialog: ({ unavailable, ownerSlug, externalId }) => (
    <div>
      {unavailable
        ? 'Unavailable'
        : `Intent: ${ownerSlug}${externalId ? ` ${externalId}` : ''}`}
    </div>
  )
}))

const mockApps = [
  {
    slug: 'boards',
    pointers: [
      { mime: 'application/vnd.example.board', open: '/b/{externalId}' }
    ]
  }
]
const mockUsePointerApps = jest.fn()
jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: () => mockUsePointerApps()
}))

const pointerFile = {
  id: 'file-id',
  name: 'Plan',
  mime: 'application/vnd.example.board',
  metadata: { externalId: 'b1' }
}

jest.mock('@/queries', () => ({
  buildFileOrFolderByIdQuery: jest.fn(() => ({
    definition: 'file-definition',
    options: {}
  })),
  buildSharedDriveFileOrFolderByIdQuery: jest.fn(() => ({
    definition: 'shared-drive-file-definition',
    options: {}
  }))
}))

describe('ShareFileView', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    flag.mockReturnValue(false)
    mockUseLocation.mockReturnValue({
      pathname: '/folder/folder-id',
      search: ''
    })
    hasQueryBeenLoaded.mockReturnValue(true)
    mockUsePointerApps.mockReturnValue({
      apps: mockApps,
      loaded: true,
      failed: false
    })
    useQuery.mockReturnValue({
      data: {
        id: 'file-id',
        name: 'Shared file'
      },
      fetchStatus: 'loaded'
    })
  })

  it('should redirect to the active tab after leaving a shared drive file', () => {
    mockUseLocation.mockReturnValue({
      pathname: '/sharings/by-me/share/shareddrive/drive-id/file-id'
    })
    mockUseParams.mockReturnValue({ driveId: 'drive-id', fileId: 'file-id' })

    render(<ShareFileView />)

    fireEvent.click(screen.getByText('Revoke self'))

    expect(mockNavigate).toHaveBeenCalledWith(
      `/sharings/${SHARING_TAB_BY_ME}`,
      {
        replace: true
      }
    )
  })

  it('should redirect to the sharings section after leaving a regular sharing', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })

    render(<ShareFileView />)

    fireEvent.click(screen.getByText('Revoke self'))

    expect(mockNavigate).toHaveBeenCalledWith(
      `/sharings/${SHARING_TAB_WITH_ME}`,
      { replace: true }
    )
  })

  it('shares a pointer through the app that declares its mime type', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    useQuery.mockReturnValue({
      data: {
        id: 'file-id',
        name: 'Plan',
        mime: 'application/vnd.example.board',
        metadata: { externalId: 'b1' }
      },
      fetchStatus: 'loaded'
    })

    render(<ShareFileView />)

    expect(screen.getByText('Intent: boards')).toBeInTheDocument()
    expect(ShareModal).not.toHaveBeenCalled()
  })

  it.each([false, true])(
    'does not open app or file sharing for ambiguous claims (reverse: %s)',
    reverse => {
      const [boards] = mockApps
      const other = { slug: 'other', pointers: [{ mime: pointerFile.mime }] }
      mockUseParams.mockReturnValue({ fileId: 'file-id' })
      mockUsePointerApps.mockReturnValue({
        apps: reverse ? [other, boards] : [boards, other],
        loaded: true,
        failed: false
      })
      useQuery.mockReturnValue({ data: pointerFile, fetchStatus: 'loaded' })

      render(<ShareFileView />)

      expect(screen.getByText('Unavailable')).toBeInTheDocument()
      expect(screen.queryByText(/^Intent:/)).toBe(null)
      expect(screen.queryByRole('button', { name: 'Revoke self' })).toBe(null)
    }
  )

  const protectedFile = (mime, externalId, metadata) => ({
    ...pointerFile,
    _type: 'io.cozy.files',
    mime,
    pointer: { externalId },
    metadata
  })

  it('shares a protected pointer through the SHARE intent of its one owning app, by its protected ID', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    const mime = 'application/vnd.twake.grist'
    mockUsePointerApps.mockReturnValue({
      apps: [{ slug: 'gristng', pointers: [{ mime }] }],
      loaded: true,
      failed: false
    })
    useQuery.mockReturnValue({
      data: protectedFile(mime, 'protected-id', { externalId: 'legacy-id' }),
      fetchStatus: 'loaded'
    })

    render(<ShareFileView />)

    expect(screen.getByText('Intent: gristng protected-id')).toBeInTheDocument()
    expect(ShareModal).not.toHaveBeenCalled()
  })

  it.each([
    [
      'without an owning app',
      'application/vnd.twake.grist',
      'protected-id',
      []
    ],
    [
      'with an unusable protected ID',
      'application/vnd.twake.docs',
      'protected-id',
      [{ slug: 'docsng', pointers: [{ mime: 'application/vnd.twake.docs' }] }]
    ],
    [
      'claimed by two apps',
      'application/vnd.twake.grist',
      'protected-id',
      [
        {
          slug: 'gristng',
          pointers: [{ mime: 'application/vnd.twake.grist' }]
        },
        { slug: 'other', pointers: [{ mime: 'application/vnd.twake.grist' }] }
      ]
    ]
  ])(
    'does not open a sharing flow for a protected file %s',
    (_, mime, externalId, apps) => {
      flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
      mockUseParams.mockReturnValue({ fileId: 'file-id' })
      mockUsePointerApps.mockReturnValue({ apps, loaded: true, failed: false })
      useQuery.mockReturnValue({
        data: protectedFile(mime, externalId, { externalId: 'legacy-id' }),
        fetchStatus: 'loaded'
      })

      render(<ShareFileView />)

      expect(screen.getByText('Unavailable')).toBeInTheDocument()
      expect(screen.queryByText('Revoke self')).toBe(null)
      expect(screen.queryByText(/^Intent:/)).toBe(null)
    }
  )

  it('waits for the apps before sharing a protected pointer', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: false,
      failed: false
    })
    useQuery.mockReturnValue({
      data: protectedFile('application/vnd.twake.grist', 'protected-id'),
      fetchStatus: 'loaded'
    })

    render(<ShareFileView />)

    expect(screen.getByText('Loading')).toBeInTheDocument()
  })

  it('shares a plain file without waiting for the apps', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: false,
      failed: false
    })

    render(<ShareFileView />)

    expect(ShareModal).toHaveBeenCalled()
    expect(screen.queryByText('Loading')).toBe(null)
  })

  it('waits for the apps before sharing a file that may be a pointer', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: false,
      failed: false
    })
    useQuery.mockReturnValue({ data: pointerFile, fetchStatus: 'loaded' })

    render(<ShareFileView />)

    expect(screen.getByText('Loading')).toBeInTheDocument()
    expect(ShareModal).not.toHaveBeenCalled()
  })

  it('says sharing is unavailable when the apps of a possible pointer cannot be loaded', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: false,
      failed: true
    })
    useQuery.mockReturnValue({ data: pointerFile, fetchStatus: 'loaded' })

    render(<ShareFileView />)

    expect(screen.getByText('Unavailable')).toBeInTheDocument()
    expect(ShareModal).not.toHaveBeenCalled()
  })

  it('shares a plain file when the apps cannot be loaded', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: false,
      failed: true
    })

    render(<ShareFileView />)

    expect(ShareModal).toHaveBeenCalled()
  })

  // Review of linagora/twake-drive#4752
  it('keeps sharing a file that is no pointer when only a refresh of the apps fails', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: mockApps,
      loaded: true,
      failed: true
    })
    useQuery.mockReturnValue({
      data: { ...pointerFile, mime: 'text/plain' },
      fetchStatus: 'loaded'
    })

    render(<ShareFileView />)

    expect(ShareModal).toHaveBeenCalled()
    expect(screen.queryByText('Unavailable')).toBe(null)
  })

  it('should preserve search params when closing the modal', () => {
    mockUseLocation.mockReturnValue({
      pathname: '/sharings/with-me/file/file-id/share',
      search: '?f.contact=person%3Aalice%40example.com'
    })
    mockUseParams.mockReturnValue({ fileId: 'file-id' })

    render(<ShareFileView />)

    ShareModal.mock.calls[0][0].onClose()

    expect(mockNavigate).toHaveBeenCalledWith(
      {
        pathname: '..',
        search: '?f.contact=person%3Aalice%40example.com'
      },
      { replace: true }
    )
  })

  it('shares a pointer as a file when Drive knows no pointer, as with drive.docs-v2.enabled off', () => {
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
    useQuery.mockReturnValue({ data: pointerFile, fetchStatus: 'loaded' })

    render(<ShareFileView />)

    expect(ShareModal).toHaveBeenCalled()
    expect(screen.queryByText(/^Intent:/)).toBe(null)
    expect(screen.queryByText('Loading')).toBe(null)
  })
})
