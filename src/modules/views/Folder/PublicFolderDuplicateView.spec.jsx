import { render, screen } from '@testing-library/react'
import React from 'react'
import { Outlet, Route, Routes } from 'react-router-dom'

import CozyClient from 'cozy-client'
import CozyStackClient from 'cozy-stack-client'

import { PublicFolderDuplicateView } from './PublicFolderDuplicateView'
import AppLike from 'test/components/AppLike'

const FOLDER_ID = 'shared-folder'

it('returns to the folder with a message when the file to duplicate is refused', async () => {
  const stackClient = new CozyStackClient({ uri: 'https://alice.example' })
  jest
    .spyOn(stackClient, 'fetchJSON')
    .mockImplementation(async (_method, path) => {
      if (!path.startsWith('/files/')) return { rows: [] }
      if (!path.startsWith(`/files/${FOLDER_ID}`)) throw new Error('Forbidden')
      return {
        data: {
          id: FOLDER_ID,
          type: 'io.cozy.files',
          attributes: { type: 'directory', name: 'Team documents' }
        }
      }
    })
  window.history.replaceState(
    { usr: { fileIds: ['minutes'] } },
    '',
    `#/folder/${FOLDER_ID}/duplicate`
  )

  render(
    <AppLike client={new CozyClient({ stackClient })}>
      <Routes>
        <Route path="folder/:folderId" element={<Outlet />}>
          <Route path="duplicate" element={<PublicFolderDuplicateView />} />
        </Route>
      </Routes>
    </AppLike>
  )

  expect(
    await screen.findByText('An error occurred, please try again.')
  ).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBe(null)
  expect(window.location.hash).toBe(`#/folder/${FOLDER_ID}`)
})
