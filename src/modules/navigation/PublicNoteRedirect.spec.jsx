import { render, waitFor } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { createMockClient } from 'cozy-client'
import { fetchURL } from 'cozy-client/dist/models/note'

import { PublicNoteRedirect } from './PublicNoteRedirect'
import AppLike from 'test/components/AppLike'

import { replaceLocation } from '@/hooks/helpers'

jest.mock('cozy-client/dist/models/note', () => ({ fetchURL: jest.fn() }))
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))

describe('PublicNoteRedirect', () => {
  it('replaces the redirect page in the history, so Back does not come back to it', async () => {
    const noteUrl = 'https://alice-notes.cozy.example/public/#/n/note-id'
    fetchURL.mockResolvedValue(noteUrl)
    window.location.hash = '#/note/note-id'

    render(
      <AppLike client={createMockClient({})}>
        <Routes>
          <Route path="/note/:fileId" element={<PublicNoteRedirect />} />
        </Routes>
      </AppLike>
    )

    await waitFor(() => expect(replaceLocation).toHaveBeenCalledWith(noteUrl))
  })
})
