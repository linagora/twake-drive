import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { DuplicateSharedDriveFilesView } from './DuplicateSharedDriveFilesView'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

const mockClient = { query: jest.fn() }
jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: () => mockClient
}))

jest.mock('@/hooks/useDisplayedFolder', () => () => ({
  displayedFolder: { _id: 'folder-1', name: 'Folder 1', path: '/Folder 1' }
}))

jest.mock('@/components/LoaderModal', () => ({
  LoaderModal: () => <div>Loading</div>
}))

describe('DuplicateSharedDriveFilesView', () => {
  it('goes back to the folder when opened without a selection', () => {
    render(
      <MemoryRouter
        future={ROUTER_FUTURE_FLAGS}
        initialEntries={['/shareddrive/drive-1/folder-1/duplicate']}
      >
        <Routes>
          <Route path="shareddrive/:driveId/:folderId">
            <Route index element={<div>Folder content</div>} />
            <Route
              path="duplicate"
              element={<DuplicateSharedDriveFilesView />}
            />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Folder content')).toBeInTheDocument()
  })
})
