import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { hasQueryBeenLoaded, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { ShareModal } from 'cozy-sharing'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui/transpiled/react/providers/CozyTheme'
import { I18n } from 'twake-i18n'

import { ShareFileView } from './ShareFileView'

import { SHARING_TAB_BY_ME, SHARING_TAB_WITH_ME } from '@/constants/config'
import en from '@/locales/en.json'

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

const renderShareFileView = () =>
  render(
    <CozyTheme>
      <I18n lang="en" dictRequire={() => en}>
        <BreakpointsProvider>
          <ShareFileView />
        </BreakpointsProvider>
      </I18n>
    </CozyTheme>
  )

describe('ShareFileView', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    flag.mockReturnValue(false)
    mockUseLocation.mockReturnValue({
      pathname: '/folder/folder-id',
      search: ''
    })
    hasQueryBeenLoaded.mockReturnValue(true)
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

    renderShareFileView()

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

    renderShareFileView()

    fireEvent.click(screen.getByText('Revoke self'))

    expect(mockNavigate).toHaveBeenCalledWith(
      `/sharings/${SHARING_TAB_WITH_ME}`,
      { replace: true }
    )
  })

  it.each([
    { mime: 'application/vnd.example.board', metadata: { externalId: 'b1' } },
    { mime: 'application/vnd.twake.docs', pointer: {} },
    {
      mime: 'application/vnd.twake.docs',
      pointer: {},
      metadata: { externalId: 'ordinary-id' }
    }
  ])('refuses the direct Share route for a candidate pointer (%p)', attrs => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    mockUseParams.mockReturnValue({ fileId: 'file-id' })
    useQuery.mockReturnValue({
      data: { id: 'file-id', _type: 'io.cozy.files', ...attrs },
      fetchStatus: 'loaded'
    })

    renderShareFileView()

    expect(screen.getByRole('dialog')).toHaveTextContent(
      'This file is not available'
    )
    expect(screen.queryByText('Revoke self')).toBe(null)
  })

  it('should preserve search params when closing the modal', () => {
    mockUseLocation.mockReturnValue({
      pathname: '/sharings/with-me/file/file-id/share',
      search: '?f.contact=person%3Aalice%40example.com'
    })
    mockUseParams.mockReturnValue({ fileId: 'file-id' })

    renderShareFileView()

    ShareModal.mock.calls[0][0].onClose()

    expect(mockNavigate).toHaveBeenCalledWith(
      {
        pathname: '..',
        search: '?f.contact=person%3Aalice%40example.com'
      },
      { replace: true }
    )
  })
})
