import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { FolderDuplicateView } from './FolderDuplicateView'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: () => ({ data: null, fetchStatus: 'pending' })
}))

jest.mock('@/hooks/useDisplayedFolder', () => () => ({
  displayedFolder: { _id: 'folder-1', name: 'Folder 1', path: '/Folder 1' }
}))

describe('FolderDuplicateView', () => {
  it('goes back to the folder when opened without a selection', () => {
    render(
      <MemoryRouter
        future={ROUTER_FUTURE_FLAGS}
        initialEntries={['/folder/folder-1/duplicate']}
      >
        <Routes>
          <Route path="folder/:folderId">
            <Route index element={<div>Folder content</div>} />
            <Route path="duplicate" element={<FolderDuplicateView />} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Folder content')).toBeInTheDocument()
  })
})
