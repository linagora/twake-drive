import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import { SharedDriveFolderBody } from './SharedDriveFolderBody'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

const mockHasWriteAccess = jest.fn()

jest.mock('cozy-client', () => ({
  useClient: () => null
}))
jest.mock('cozy-sharing', () => ({
  useSharingContext: () => ({ hasWriteAccess: mockHasWriteAccess })
}))
jest.mock('cozy-ui/transpiled/react/ActionsMenu/Actions', () => ({
  makeActions: () => []
}))
jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: () => ({})
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false, isMobile: true })
}))
jest.mock('twake-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
jest.mock('react-redux', () => ({ useDispatch: () => jest.fn() }))
jest.mock('@/lib/ModalContext', () => ({ useModalContext: () => ({}) }))
jest.mock('@/modules/actions', () => ({}))
jest.mock('@/modules/actions/components/duplicateTo', () => ({}))
jest.mock('@/modules/actions/components/moveTo', () => ({}))
jest.mock('@/modules/folder/components/FolderBody', () => ({
  FolderBody: ({ renderEmptyComponent }) => renderEmptyComponent()
}))
jest.mock('@linagora/twake-icons', () => ({ Icon: () => null }))
jest.mock('@/hooks', () => ({
  useCurrentFolderId: () => 'folder-id',
  useDisplayedFolder: () => ({ displayedFolder: null })
}))
jest.mock('@/modules/shareddrives/hooks/useSharedDriveFolder', () => ({
  useSharedDriveFolder: () => ({ sharedDriveResult: null })
}))
jest.mock('@/modules/upload/UploadButton', () => ({
  UploadButton: ({ label }) => <button>{label}</button>
}))

const renderEmptyFolder = () =>
  render(
    <MemoryRouter future={ROUTER_FUTURE_FLAGS}>
      <SharedDriveFolderBody folderId="folder-id" queryResults={[]} />
    </MemoryRouter>
  )

// Issue #4368: a read-only member of a shared drive saw an import button
describe('SharedDriveFolderBody on a phone, empty folder', () => {
  it('offers no import to a read-only member', () => {
    mockHasWriteAccess.mockReturnValue(false)

    renderEmptyFolder()

    expect(screen.getByText('empty.title')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBe(null)
  })

  it('offers the import to a member who can write', () => {
    mockHasWriteAccess.mockReturnValue(true)

    renderEmptyFolder()

    expect(screen.getByRole('button')).toHaveTextContent('toolbar.menu_upload')
  })
})
