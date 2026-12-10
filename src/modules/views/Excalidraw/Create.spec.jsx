import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import Create from './Create'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('@/modules/views/Excalidraw/useCreateFile', () => ({
  useCreateFile: () => ({ status: 'loaded', fileId: 'file1' })
}))

const Editor = () => {
  const { search } = useLocation()
  return (
    <div data-testid="return-link">
      {new URLSearchParams(search).get('redirectLink')}
    </div>
  )
}

const setup = state =>
  render(
    <MemoryRouter
      future={ROUTER_FUTURE_FLAGS}
      initialEntries={[{ pathname: '/excalidraw/create/d1/f1', state }]}
    >
      <Routes>
        <Route
          path="excalidraw/create/:driveId/:folderId"
          element={<Create />}
        />
        <Route path="excalidraw/:driveId/:fileId" element={<Editor />} />
      </Routes>
    </MemoryRouter>
  )

describe('Excalidraw Create', () => {
  it('returns to the Twake Space folder the drawing was created from', () => {
    setup({ fromPathname: '/embed/sharings/d1/f1' })

    expect(screen.getByTestId('return-link')).toHaveTextContent(
      'drive#/embed/sharings/d1/f1'
    )
  })

  it('returns to the shared drive folder when created from Drive', () => {
    setup(null)

    expect(screen.getByTestId('return-link')).toHaveTextContent(
      'drive#/shareddrive/d1/f1'
    )
  })
})
