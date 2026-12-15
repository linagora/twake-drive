import { act, render } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import OnlyOffice from '@/modules/views/OnlyOffice'

const mockMounts = []
let navigate

jest.mock(
  'cozy-ui/transpiled/react/Dialog',
  () =>
    ({ children }) =>
      children
)
jest.mock('@/components/useHead', () => jest.fn())
jest.mock('@/modules/views/OnlyOffice/Editor', () => () => null)
jest.mock('@/modules/views/OnlyOffice/OnlyOfficeProvider', () => {
  const { useState } = jest.requireActual('react')
  return {
    OnlyOfficeProvider: ({ fileId, children }) => {
      // Runs once per mount: a new entry means a fresh provider
      useState(() => mockMounts.push(fileId))
      return children
    }
  }
})

const Navigator = () => {
  navigate = useNavigate()
  return null
}

describe('OnlyOffice', () => {
  it('starts afresh for each file, so an answer for the file left is dropped', () => {
    render(
      <MemoryRouter
        future={ROUTER_FUTURE_FLAGS}
        initialEntries={['/onlyoffice/file-a']}
      >
        <Routes>
          <Route path="onlyoffice/:fileId" element={<OnlyOffice />} />
        </Routes>
        <Navigator />
      </MemoryRouter>
    )

    act(() => navigate('/onlyoffice/file-b'))

    expect(mockMounts).toEqual(['file-a', 'file-b'])
  })
})
