import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'
import { setupStoreAndClient } from 'test/setup'

import { useSelectionContext } from '@/modules/selection/SelectionProvider'
import { FavoritesView } from '@/modules/views/Favorites/FavoritesView'

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('@/hooks', () => ({
  useFolderSort: () => [{ attribute: 'name', order: 'asc' }, jest.fn(), true]
}))
// The layout around the list loads banners and settings of its own
jest.mock(
  '@/modules/views/Folder/FolderView',
  () =>
    ({ children }) =>
      children
)
jest.mock('@/modules/views/Folder/FolderViewHeader', () => () => null)
jest.mock('@/modules/views/Folder/virtualized/FolderViewBody', () => {
  const Body = ({ queryResults }) => {
    const {
      selectedItems,
      toggleSelectedItem,
      showSelectionBar,
      isSelectionBarVisible
    } = useSelectionContext()
    // A right-click or a row menu selects the row and opens the bar
    const selectFromMenu = file => {
      toggleSelectedItem(file)
      showSelectionBar()
    }

    return (
      <>
        {queryResults[0].data.map(file => (
          <button key={file._id} onClick={() => selectFromMenu(file)}>
            {file.name}
          </button>
        ))}
        {isSelectionBarVisible && (
          <div role="toolbar">{`${selectedItems.length} selected`}</div>
        )}
      </>
    )
  }
  return Body
})

const mockUseQuery = require('cozy-client/dist/hooks/useQuery')

const makeFavorite = i => ({ ...generateFile({ i }), _id: `file-${i}` })

const setup = favorites => {
  const { store, client } = setupStoreAndClient()
  client.stackClient.fetchJSON = jest
    .fn()
    .mockResolvedValue({ data: [], rows: [] })
  mockUseQuery.mockReturnValue({ fetchStatus: 'loaded', data: favorites })
  const makeTree = () => (
    <AppLike client={client} store={store}>
      <FavoritesView />
    </AppLike>
  )
  const { rerender } = render(makeTree())

  return {
    listFavorites: nextFavorites => {
      mockUseQuery.mockReturnValue({
        fetchStatus: 'loaded',
        data: nextFavorites
      })
      rerender(makeTree())
    }
  }
}

// https://github.com/linagora/twake-drive/issues/4468
describe('FavoritesView selection', () => {
  const kept = makeFavorite(1)
  const removed = makeFavorite(2)

  it('closes the selection bar when the selected item leaves the favorites', () => {
    const { listFavorites } = setup([removed])
    fireEvent.click(screen.getByText(removed.name))
    expect(screen.getByRole('toolbar')).toHaveTextContent('1 selected')

    listFavorites([])

    expect(screen.queryByRole('toolbar')).toBe(null)
  })

  it('keeps the selected items that are still favorites', () => {
    const { listFavorites } = setup([kept, removed])
    fireEvent.click(screen.getByText(kept.name))
    fireEvent.click(screen.getByText(removed.name))

    listFavorites([kept])

    expect(screen.getByRole('toolbar')).toHaveTextContent('1 selected')
  })
})
