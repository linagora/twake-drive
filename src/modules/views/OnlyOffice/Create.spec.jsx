import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import Create from './Create'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('twake-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
jest.mock('@/modules/views/OnlyOffice/useCreateFile', () => ({
  __esModule: true,
  default: () => ({ status: 'loaded', fileId: 'file1' })
}))
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('@/modules/views/OnlyOffice/helpers'),
  canWriteOfficeDocument: () => true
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
      initialEntries={[{ pathname: '/onlyoffice/create/d1/f1/text', state }]}
    >
      <Routes>
        <Route
          path="onlyoffice/create/:driveId/:folderId/:fileClass"
          element={<Create />}
        />
        <Route path="onlyoffice/:driveId/:fileId" element={<Editor />} />
      </Routes>
    </MemoryRouter>
  )

describe('OnlyOffice Create', () => {
  it('returns to the Twake Space folder the document was created from', () => {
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
