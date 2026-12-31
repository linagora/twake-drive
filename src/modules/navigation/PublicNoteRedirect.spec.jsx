import { act, render, waitFor } from '@testing-library/react'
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
  it('goes to the note the user is on, not to a note left while it loaded', async () => {
    const noteUrl = id => `https://alice-notes.cozy.example/public/#/n/${id}`
    let resolveFirstNote
    fetchURL
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFirstNote = resolve
        })
      )
      .mockResolvedValueOnce(noteUrl('note-b'))
    window.location.hash = '#/note/note-a'

    render(
      <AppLike client={createMockClient({})}>
        <Routes>
          <Route path="/note/:fileId" element={<PublicNoteRedirect />} />
        </Routes>
      </AppLike>
    )
    await waitFor(() => expect(fetchURL).toHaveBeenCalledTimes(1))
    window.location.hash = '#/note/note-b'
    await waitFor(() =>
      expect(replaceLocation).toHaveBeenCalledWith(noteUrl('note-b'))
    )
    await act(async () => resolveFirstNote(noteUrl('note-a')))

    expect(replaceLocation).toHaveBeenCalledTimes(1)
  })
})
