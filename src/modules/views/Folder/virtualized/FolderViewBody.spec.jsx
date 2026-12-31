import { render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'
import { createStore } from 'redux'

import { createMockClient } from 'cozy-client'
import CozyRealtime from 'cozy-realtime'

import FolderViewBody from './FolderViewBody'
import AppLike from 'test/components/AppLike'

jest.mock('cozy-realtime', () =>
  jest.fn(() => ({
    subscribe: jest.fn(),
    on: jest.fn(),
    removeListener: jest.fn(),
    stop: jest.fn()
  }))
)
jest.mock('@/locales', () => ({
  getDriveI18n: () => ({ t: key => key })
}))

const statById = jest.fn().mockResolvedValue({ included: [], links: {} })
const client = createMockClient({})
client.getStackClient = () => ({ collection: () => ({ statById }) })
const store = createStore(() => ({
  filelist: { isTypingNewFolderName: false }
}))

describe('FolderViewBody', () => {
  // Issue 3974: the shared drive view loads its folder and keeps it up to date,
  // so a second load from the body doubles the requests and the connection.
  it('loads nothing more for an empty shared drive folder', () => {
    window.location.hash = '#/shareddrive/drive-id/folder-id'

    render(
      <AppLike client={client} store={store}>
        <Routes>
          <Route
            path="/shareddrive/:driveId/:folderId"
            element={
              <FolderViewBody
                currentFolderId="folder-id"
                driveId="drive-id"
                queryResults={[
                  { fetchStatus: 'loaded', lastUpdate: 1, data: [] }
                ]}
                actions={[]}
                canUpload={false}
                orderProps={{
                  sortOrder: { attribute: 'name', order: 'asc' },
                  setOrder: jest.fn(),
                  isSettingsLoaded: true
                }}
              />
            }
          />
        </Routes>
      </AppLike>
    )

    expect(screen.getByTestId('empty-folder')).toBeInTheDocument()
    expect(CozyRealtime).not.toHaveBeenCalled()
    expect(statById).not.toHaveBeenCalled()
  })
})
