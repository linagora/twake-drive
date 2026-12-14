import { render, waitFor } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { createMockClient, useFetchShortcut } from 'cozy-client'

import ExternalRedirect from './ExternalRedirect'
import AppLike from 'test/components/AppLike'

import { replaceLocation } from '@/hooks/helpers'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useFetchShortcut: jest.fn()
}))
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))

describe('ExternalRedirect', () => {
  it('replaces the redirect page in the history, so Back does not come back to it', async () => {
    useFetchShortcut.mockReturnValue({
      shortcutInfos: { data: { url: 'https://example.com/doc' } },
      fetchStatus: 'loaded'
    })
    window.location.hash = '#/external/shortcut-id'

    render(
      <AppLike client={createMockClient({})}>
        <Routes>
          <Route path="/external/:fileId" element={<ExternalRedirect />} />
        </Routes>
      </AppLike>
    )

    await waitFor(() =>
      expect(replaceLocation).toHaveBeenCalledWith('https://example.com/doc')
    )
  })
})
