import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'

import { SharedDriveFolderBody } from './SharedDriveFolderBody'

import AppLike from 'test/components/AppLike'

import en from '@/locales/en.json'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  default: () => ({ isDesktop: false, isMobile: true })
}))
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ driveId: 'drive-id', folderId: 'folder-id' })
}))

const renderEmptyFolder = ({ canWrite }) =>
  render(
    <AppLike
      client={createMockClient({})}
      sharingContextValue={{
        hasWriteAccess: (folderId, driveId) =>
          canWrite && folderId === 'folder-id' && driveId === 'drive-id',
        getRecipients: () => [],
        isOwner: () => false,
        hasSharedParent: () => false,
        getSharedParentPath: () => null,
        refresh: () => {}
      }}
    >
      <SharedDriveFolderBody folderId="folder-id" queryResults={[]} />
    </AppLike>
  )

const getUploadButton = () =>
  screen.queryByRole('button', { name: en.toolbar.menu_upload })

describe('SharedDriveFolderBody on a phone, empty folder (#4368)', () => {
  beforeEach(() => {
    jest.spyOn(window, 'scroll').mockImplementation()
  })

  it('offers no import to a read-only member', async () => {
    renderEmptyFolder({ canWrite: false })

    expect(await screen.findByText(en.empty.title)).toBeInTheDocument()
    expect(getUploadButton()).toBe(null)
  })

  it('offers the import to a member who can write', async () => {
    renderEmptyFolder({ canWrite: true })

    expect(await screen.findByText(en.empty.mobile_text)).toBeInTheDocument()
    expect(getUploadButton()).toBeInTheDocument()
  })
})
