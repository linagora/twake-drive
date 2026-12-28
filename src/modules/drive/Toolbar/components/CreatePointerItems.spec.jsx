import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { Q, createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import CreatePointerItems from './CreatePointerItems'
import AppLike from 'test/components/AppLike'

import { ROOT_DIR_ID } from '@/constants/config'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'

jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: jest.fn()
}))
jest.mock('cozy-ui-plus/dist/AppIcon', () => () => null)

const boards = {
  slug: 'boards',
  name: 'Boards',
  client_url_flag: 'boards.client-url',
  pointers: [
    {
      mime: 'application/vnd.example.board',
      create: '/#/b/new/?dir_id={dirId}'
    }
  ]
}

const sharing = {
  _id: 'shared-drive',
  _type: 'io.cozy.sharings',
  members: [
    { status: 'owner', instance: 'https://alice.example.com/' },
    { status: 'ready', instance: 'https://bob.example.com/' }
  ]
}

const boardsOnOwner = {
  ...boards,
  pointers: [
    {
      ...boards.pointers[0],
      create: '/#/b/new/?dir_id={dirId}&instance={instance}'
    }
  ]
}

const setup = (apps, displayedFolder = null, sharings = []) => {
  usePointerApps.mockReturnValue({ apps, loaded: true, failed: false })
  const client = createMockClient({
    clientOptions: { uri: window.location.origin },
    queries: sharings.length
      ? {
          'io.cozy.sharings/driveId/shared-drive': {
            doctype: 'io.cozy.sharings',
            definition: Q('io.cozy.sharings').getById('shared-drive'),
            data: sharings
          }
        }
      : {}
  })
  jest.spyOn(client, 'query')
  render(
    <AppLike client={client}>
      <Routes>
        {['/:space?/:driveId?', '/folder/:folderId'].map(path => (
          <Route
            key={path}
            path={path}
            element={
              <CreatePointerItems
                displayedFolder={displayedFolder}
                isReadOnly={false}
                onClick={jest.fn()}
              />
            }
          />
        ))}
      </Routes>
    </AppLike>
  )
  return client
}

describe('CreatePointerItems', () => {
  beforeEach(() => {
    flag.mockImplementation(name =>
      name === 'boards.client-url' ? window.location.origin : false
    )
  })

  afterEach(() => {
    flag.mockImplementation(() => false)
    window.history.replaceState(null, '', '/')
  })

  it.each([
    ['the root when no folder is displayed', null, ROOT_DIR_ID],
    ['the displayed subfolder', { _id: 'folder-42' }, 'folder-42']
  ])('opens the creation URL for %s', (_, displayedFolder, expectedDirId) => {
    setup([boards], displayedFolder)

    fireEvent.click(screen.getByText('Boards'))

    expect(window.location.hash).toBe(`#/b/new/?dir_id=${expectedDirId}`)
  })

  // A document created before the folder of the address is read, or after that
  // read failed, would be filed at the root instead of in that folder.
  it('does not offer document creation while the folder of the address is unknown', () => {
    window.location.hash = '#/folder/folder-42'
    setup([boards])

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it.each([
    ['root', '#/folder', ROOT_DIR_ID],
    ['trash', '#/trash', ROOT_DIR_ID]
  ])(
    'offers creation at once in the %s, before its folder is read',
    (_, address, expectedDirId) => {
      window.location.hash = address
      setup([boards])

      fireEvent.click(screen.getByText('Boards'))

      expect(window.location.hash).toBe(`#/b/new/?dir_id=${expectedDirId}`)
    }
  )

  it('hides a creation route outside the configured prefix without hiding valid entries', () => {
    flag.mockReturnValue(window.location.origin + '/workspace/')
    setup([
      {
        ...boards,
        slug: 'other',
        name: 'Other',
        pointers: [{ mime: 'text/plain', create: '/../other' }]
      },
      boards
    ])

    expect(screen.queryByText('Other')).toBe(null)
    expect(screen.getByText('Boards')).toBeInTheDocument()
  })

  it('hides an ambiguous creation but leaves the app’s other document type available', () => {
    setup([
      { slug: 'other', pointers: [{ mime: boards.pointers[0].mime }] },
      boards,
      {
        ...boards,
        slug: 'lists',
        name: 'Lists',
        pointers: [
          { mime: 'application/vnd.example.list', create: '/#/list/new' }
        ]
      }
    ])

    expect(screen.queryByText('Boards')).toBe(null)
    expect(screen.getByText('Lists')).toBeInTheDocument()
  })

  it('creates in a shared drive folder on the instance that owns the drive', () => {
    window.location.hash = '#/shareddrive/shared-drive'
    const [owner, recipient] = sharing.members
    setup([boardsOnOwner], { _id: 'folder-42' }, [
      { ...sharing, members: [recipient, owner] }
    ])

    fireEvent.click(screen.getByText('Boards'))

    expect(window.location.hash).toBe(
      '#/b/new/?dir_id=folder-42&instance=alice.example.com'
    )
  })

  // The folder view shares the query: a refetch failing here would replace it
  // with an error page
  it('reads the owner the folder view loaded without fetching the drive again', () => {
    const client = setup(
      [boards],
      { _id: 'folder-42', driveId: 'shared-drive' },
      [sharing]
    )

    expect(screen.getByText('Boards')).toBeInTheDocument()
    expect(
      client.query.mock.calls.map(([query]) => query.doctype)
    ).not.toContain('io.cozy.sharings')
  })

  it.each(['alice.example.com', 'localhost:8080', 'https://'])(
    'offers no creation in a shared drive whose owner URL is %s',
    instance => {
      setup([boards], { _id: 'folder-42', driveId: 'shared-drive' }, [
        { ...sharing, members: [{ status: 'owner', instance }] }
      ])

      expect(screen.queryByText('Boards')).toBe(null)
    }
  )

  it('does not offer document creation while the shared drive folder is loading', () => {
    window.location.hash = '#/shareddrive/shared-drive'
    setup([boards], null, [sharing])

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it('does not offer creation in a shared drive whose owner is not known yet', () => {
    setup([boards], { _id: 'folder-42', driveId: 'shared-drive' })

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it.each([
    [true, 1],
    [false, 0]
  ])(
    'with drive.docs-v2.enabled %s, offers %s entry of the installed app',
    (isEnabled, count) => {
      flag.mockImplementation(name => {
        if (name === 'boards.client-url') return window.location.origin
        return name === 'drive.docs-v2.enabled' && isEnabled
      })
      const { usePointerApps: useInstalledPointerApps } = jest.requireActual(
        '@/modules/externalApps/usePointerApps'
      )
      usePointerApps.mockImplementation(useInstalledPointerApps)
      render(
        <AppLike
          client={createMockClient({
            clientOptions: { uri: window.location.origin },
            queries: {
              'io.cozy.apps': {
                doctype: 'io.cozy.apps',
                definition: Q('io.cozy.apps'),
                data: [{ ...boards, _id: 'boards', _type: 'io.cozy.apps' }]
              }
            }
          })}
        >
          <CreatePointerItems
            displayedFolder={{ _id: 'folder-42' }}
            isReadOnly={false}
            onClick={jest.fn()}
          />
        </AppLike>
      )

      expect(screen.queryAllByText('Boards')).toHaveLength(count)
    }
  )
})
