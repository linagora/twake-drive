import { act, render } from '@testing-library/react'
import React from 'react'

import { FavoritesView } from './FavoritesView'
import AppLike from 'test/components/AppLike'
import { setupStoreAndClient } from 'test/setup'

jest.mock('cozy-client/dist/hooks/useQuery', () =>
  jest.fn(() => ({ fetchStatus: 'loaded', data: [] }))
)
jest.mock('cozy-sharing', () => ({
  ...jest.requireActual('cozy-sharing'),
  useSharingContext: jest.fn(() => ({ byDocId: {} }))
}))
// The list, the toolbar and the add button play no part in the tab title
jest.mock('@/modules/views/Folder/virtualized/FolderViewBody', () => ({
  __esModule: true,
  default: (): null => null
}))
jest.mock('@/modules/drive/Toolbar', () => ({
  __esModule: true,
  default: (): null => null
}))

describe('FavoritesView', () => {
  // https://github.com/linagora/twake-drive/issues/4374
  it('replaces the title of the previous page in the browser tab', async () => {
    const { client, store } = setupStoreAndClient()
    client.appMetadata = { prefix: 'Twake', name: 'Drive' }
    client.plugins.realtime = {
      subscribe: jest.fn(),
      unsubscribe: jest.fn()
    }
    client.query = jest.fn().mockResolvedValue({ data: [] })
    client.stackClient.fetchJSON = jest.fn().mockResolvedValue({ data: [] })
    document.title = 'solo.txt () - Twake Drive'

    await act(async () => {
      render(
        <AppLike client={client} store={store}>
          <FavoritesView />
        </AppLike>
      )
    })

    expect(document.title).toBe('Favorites - Twake Drive')
  })
})
