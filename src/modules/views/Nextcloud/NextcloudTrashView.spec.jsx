import { render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import CozyClient from 'cozy-client'

import { NextcloudTrashView } from './NextcloudTrashView'
import AppLike from 'test/components/AppLike'
import { setupStoreAndClient } from 'test/setup'

jest.mock('@/modules/nextcloud/components/NextcloudBreadcrumb', () => ({
  NextcloudBreadcrumb: () => null
}))
jest.mock('@/modules/nextcloud/components/NextcloudTrashFolderBody', () => ({
  NextcloudTrashFolderBody: ({ queryResults }) => (
    <div>{`trash ${queryResults[0].fetchStatus}`}</div>
  )
}))

describe('NextcloudTrashView', () => {
  const setup = async ({ search = '', files }) => {
    jest
      .spyOn(CozyClient.prototype, 'requestQuery')
      .mockResolvedValue({ data: files })
    window.location.hash = `#/nextcloud/account-id/trash${search}`
    const { store, client } = setupStoreAndClient()
    client.plugins.realtime = { subscribe: jest.fn(), unsubscribe: jest.fn() }

    render(
      <AppLike client={client} store={store}>
        <Routes>
          <Route
            path="nextcloud/:sourceAccount/trash"
            element={<NextcloudTrashView />}
          />
        </Routes>
      </AppLike>
    )
    await screen.findByText('trash loaded')

    return screen.getByRole('button', { name: 'Empty trash' })
  }

  afterEach(() => {
    jest.restoreAllMocks()
    window.location.hash = ''
  })

  it('disables Empty trash when the Nextcloud trash is empty', async () => {
    const button = await setup({ files: [] })

    expect(button).toBeDisabled()
  })

  it('keeps Empty trash when the Nextcloud trash holds a file', async () => {
    const button = await setup({
      files: [
        {
          _id: 'file-id',
          _type: 'io.cozy.remote.nextcloud.files',
          type: 'file',
          name: 'old.txt',
          parentPath: '/trash/',
          trashed: true,
          cozyMetadata: { sourceAccount: 'account-id' }
        }
      ]
    })

    expect(button).toBeEnabled()
  })

  // Emptying from a trashed folder empties the whole Nextcloud trash
  it('keeps Empty trash in an empty folder of the Nextcloud trash', async () => {
    const button = await setup({
      search: '?path=/trash/Projects.d1721754243',
      files: []
    })

    expect(button).toBeEnabled()
  })
})
