import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import flag from 'cozy-flags'
import { VirtuosoMockContext } from 'cozy-ui/transpiled/react/Table/Virtualized'

import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'
import { setupStoreAndClient } from 'test/setup'

import { loadLocales } from '@/locales'
import enLocale from '@/locales/en.json'
import AppRoute from '@/modules/navigation/AppRoute'

jest.mock('modules/views/Drive/useTrashRedirect', () => ({
  useTrashRedirect: jest.fn()
}))

jest.mock('../../upload/DropzoneDnD', () => ({ children }) => (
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
  useDisplayedFolder: jest.fn().mockReturnValue({
    displayedFolder: { _id: '1234', id: '1234', type: 'directory' }
  }),
  useFolderSort: jest.fn(() => [
    { attribute: 'name', order: 'asc' },
    jest.fn(),
    true
  ])
}))

jest.mock('modules/shareddrives/hooks/useSharedDrives', () => ({
  useSharedDrives: jest.fn().mockReturnValue([])
}))

jest.mock('components/useHead', () => jest.fn())

jest.mock('@/modules/shareddrives/hooks/useSharedDriveFolder', () => ({
  useSharedDriveFolder: jest.fn().mockReturnValue({
    sharedDriveQuery: {},
    sharedDriveResult: { data: null }
  })
}))

describe('Drive View', () => {
  beforeAll(() => loadLocales('en', async () => enLocale))
  afterEach(() => flag.mockReset())

  const setup = ({ files = [], sharingContextValue } = {}) => {
    const { store, client } = setupStoreAndClient()
    client.plugins.realtime = {
      subscribe: jest.fn(),
      unsubscribe: jest.fn()
    }
    client.query = jest.fn().mockReturnValue({ data: [] })
    client.fetchQueryAndGetFromState = jest.fn().mockReturnValue({ data: [] })
    const getQueryFromState = client.getQueryFromState.bind(client)
    jest
      .spyOn(client, 'getQueryFromState')
      .mockImplementation((as, options) => {
        if (as === 'file 1234 name asc') return { data: files }
        if (as === 'directory 1234 name asc') return { data: [] }
        return getQueryFromState(as, options)
      })
    const rendered = render(
      <AppLike
        client={client}
        store={store}
        sharingContextValue={sharingContextValue}
      >
        <VirtuosoMockContext.Provider
          value={{ viewportHeight: 400, itemHeight: 48 }}
        >
          <AppRoute />
        </VirtuosoMockContext.Provider>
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

  it('hides Download on select-all when a received pointer is filtered out', async () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const file = generateFile({ i: 1, dir_id: '1234' })
    const receivedPointer = {
      ...generateFile({ i: 2, dir_id: '1234', ext: '.docs-note' }),
      pointer: { externalId: 'external' },
      relationships: {
        referenced_by: { data: [{ id: 'received', type: 'io.cozy.sharings' }] }
      }
    }
    await act(async () => {
      setup({
        files: [file, receivedPointer],
        sharingContextValue: {
          allLoaded: true,
          byDocId: {},
          isOwner: id => id !== receivedPointer._id,
          hasWriteAccess: () => false,
          getRecipients: () => [],
          getSharingLink: () => null
        }
      })
    })

    expect(screen.queryByTitle(receivedPointer.name)).toBe(null)

    fireEvent.click(screen.getByTitle(file.name))
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(
      screen.getByRole('button', { name: 'Clear Selection' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download' })).toBe(null)
  })
})
