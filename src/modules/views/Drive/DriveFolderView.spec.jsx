import { act, render } from '@testing-library/react'
import React from 'react'

import AppLike from 'test/components/AppLike'
import { setupStoreAndClient } from 'test/setup'

import AppRoute from '@/modules/navigation/AppRoute'
import { useDriveQueries } from '@/modules/views/Drive/useDriveQueries'

jest.mock('modules/views/Drive/useTrashRedirect', () => ({
  useTrashRedirect: jest.fn()
}))

jest.mock('../../upload/Dropzone', () => ({ children }) => (
  <div>{children}</div>
))

jest.mock(
  '../Folder/FolderViewBreadcrumb',
  () =>
    ({ rootBreadcrumbPath, currentFolderId }) => (
      <div
        data-path={rootBreadcrumbPath}
        data-folder-id={currentFolderId}
        data-testid="FolderViewBreadcrumb"
      />
    )
)

jest.mock('hooks', () => ({
  useCurrentFolderId: jest.fn().mockReturnValue('1234'),
  useDisplayedFolder: jest.fn().mockReturnValue({ id: '5678' }),
  useFolderSort: jest.fn(() => [{ attribute: 'name', order: 'asc' }, jest.fn()])
}))

jest.mock('modules/shareddrives/hooks/useSharedDrives', () => ({
  useSharedDrives: jest.fn().mockReturnValue([])
}))

jest.mock('components/useHead', () => jest.fn())

jest.mock('@/modules/views/Drive/useDriveQueries', () => ({
  useDriveQueries: jest.fn()
}))

jest.mock('@/modules/views/Folder/FolderViewBody', () => ({
  __esModule: true,
  default: ({ queryResults }) =>
    queryResults
      .flatMap(({ data }) => data)
      .map(({ _id, name }) => <span key={_id}>{name}</span>)
}))

jest.mock('@/modules/shareddrives/hooks/useSharedDriveFolder', () => ({
  useSharedDriveFolder: jest.fn().mockReturnValue({
    sharedDriveQuery: {},
    sharedDriveResult: { data: null }
  })
}))

describe('Drive View', () => {
  const setup = (files = []) => {
    useDriveQueries.mockReturnValue({
      allResults: [
        { data: [], fetchStatus: 'loaded' },
        { data: files, fetchStatus: 'loaded' }
      ],
      isInError: false,
      isLoading: false,
      isPending: false
    })
    const { store, client } = setupStoreAndClient()
    client.plugins.realtime = {
      subscribe: jest.fn(),
      unsubscribe: jest.fn()
    }
    client.query = jest.fn().mockReturnValue({ data: [] })
    client.fetchQueryAndGetFromState = jest.fn().mockReturnValue({ data: [] })
    const rendered = render(
      <AppLike client={client} store={store}>
        <AppRoute />
      </AppLike>
    )
    return { ...rendered, client }
  }

  it('should use FolderViewBreadcrumb with correct rootBreadcrumbPath', async () => {
    let render

    await act(async () => {
      render = await setup()
    })

    const { getByTestId } = render
    expect(getByTestId('FolderViewBreadcrumb')).toBeTruthy()
    expect(
      getByTestId('FolderViewBreadcrumb').hasAttribute('data-path')
    ).toEqual(true)
    expect(
      getByTestId('FolderViewBreadcrumb').getAttribute('data-folder-id')
    ).toEqual('1234')
  })

  it('does not list the sharing shortcuts', async () => {
    let render

    await act(async () => {
      render = await setup([
        { _id: 'file', name: 'a.txt' },
        { _id: 'bookmark', name: 'b.url', class: 'shortcut' },
        {
          _id: 'sharing-shortcut',
          name: 'Team.url',
          class: 'shortcut',
          metadata: { sharing: { status: 'seen' } }
        }
      ])
    })

    expect(render.queryByText('a.txt')).toBeInTheDocument()
    expect(render.queryByText('b.url')).toBeInTheDocument()
    expect(render.queryByText('Team.url')).toBe(null)
  })
})
