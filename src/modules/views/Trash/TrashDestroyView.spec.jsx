import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { TrashDestroyView } from './TrashDestroyView'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: () => null,
  useQuery: () => ({ data: null, fetchStatus: 'pending' })
}))

jest.mock('cozy-sharing', () => ({
  useSharingContext: () => ({ refresh: jest.fn() })
}))

describe('TrashDestroyView', () => {
  it('goes back to the trash when opened without a selection', () => {
    render(
      <MemoryRouter
        future={ROUTER_FUTURE_FLAGS}
        initialEntries={['/trash/folder-1/destroy']}
      >
        <Routes>
          <Route path="trash/:folderId">
            <Route index element={<div>Folder content</div>} />
            <Route path="destroy" element={<TrashDestroyView />} />
          </Route>
        </Routes>
      </MemoryRouter>
    )

    expect(screen.getByText('Folder content')).toBeInTheDocument()
  })
})
