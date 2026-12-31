import { render, screen } from '@testing-library/react'
import React from 'react'

import { PublicFolderView } from './PublicFolderView'
import AppLike from 'test/components/AppLike'
import { setupStoreAndClient } from 'test/setup'

import enLocale from '@/locales/en.json'

jest.mock('cozy-sharing', () => ({
  ...jest.requireActual('cozy-sharing'),
  useSharingContext: () => ({ byDocId: {}, refresh: jest.fn() }),
  useSharingInfos: () => ({ loading: false })
}))
// An editable link: the visitor may write where the link gives access
jest.mock('./usePublicWritePermissions', () => () => ({
  hasWritePermissions: true
}))
jest.mock('@/hooks', () => ({
  ...jest.requireActual('@/hooks'),
  useCurrentFolderId: () => 'folder-outside-the-link',
  useDisplayedFolder: () => ({ displayedFolder: null })
}))
jest.mock('@/modules/views/Folder/FolderViewBreadcrumb', () => () => null)

// Intent: linagora/twake-drive#4433
describe('PublicFolderView when the folder cannot be loaded', () => {
  const setup = () => {
    const { store, client } = setupStoreAndClient()
    client.plugins.realtime = {
      subscribe: jest.fn(),
      unsubscribe: jest.fn()
    }
    client.query = jest.fn().mockReturnValue({ data: [] })
    client.collection = () => ({
      statById: () => Promise.reject(new Error('403 Forbidden'))
    })

    render(
      <AppLike client={client} store={store}>
        <PublicFolderView />
      </AppLike>
    )
  }

  it('shows an error and offers neither creation nor upload', async () => {
    // The table header drawn while loading warns in the test environment
    jest.spyOn(console, 'error').mockImplementation()
    setup()

    expect(
      await screen.findByText(enLocale.error.open_folder)
    ).toBeInTheDocument()
    expect(screen.queryByTestId('empty-folder')).toBe(null)
    expect(
      screen.queryByRole('button', { name: enLocale.toolbar.menu_create })
    ).toBe(null)
    expect(screen.queryByRole('button', { name: enLocale.upload.label })).toBe(
      null
    )
    expect(
      screen.queryByRole('button', { name: enLocale.toolbar.menu_upload })
    ).toBe(null)
  })
})
