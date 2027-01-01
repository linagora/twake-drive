import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { Q, createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import CreatePointerItems from './CreatePointerItems'
import AppLike from 'test/components/AppLike'

import {
  NOLONGERSHARED_DIR_ID,
  ROOT_DIR_ID,
  SHAREDWITHME_DIR_ID
} from '@/constants/config'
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
      create: '/#/b/new/?dir_id={dirId}&instance={instance}&drive_id={driveId}'
    }
  ]
}

const personalFolder = {
  _id: 'folder-42',
  type: 'directory',
  dir_id: ROOT_DIR_ID
}

const setup = (
  apps,
  displayedFolder = null,
  sharings = [],
  { sharingContext = {}, folders = [], folderByPath } = {}
) => {
  usePointerApps.mockReturnValue({ apps, loaded: true, failed: false })
  const client = createMockClient({
    clientOptions: { uri: window.location.origin },
    queries: {
      ...(sharings.length && {
        'io.cozy.sharings/driveId/shared-drive': {
          doctype: 'io.cozy.sharings',
          definition: Q('io.cozy.sharings').getById('shared-drive'),
          data: sharings
        }
      }),
      ...(folders.length && {
        folders: {
          doctype: 'io.cozy.files',
          definition: Q('io.cozy.files'),
          data: folders
        }
      })
    }
  })
  jest.spyOn(client, 'query')
  if (folderByPath) {
    jest
      .spyOn(client, 'fetchQueryAndGetFromState')
      .mockImplementation(async () => {
        if (folderByPath instanceof Error) throw folderByPath
        return { data: [folderByPath] }
      })
  }
  const tree = context => (
    <AppLike
      client={client}
      sharingContextValue={{
        allLoaded: true,
        byDocId: {},
        isSharedDrive: () => false,
        ...context
      }}
    >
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
  const { rerender } = render(tree(sharingContext))
  return { client, rerenderWith: context => rerender(tree(context)) }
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
    ['the displayed subfolder', personalFolder, 'folder-42']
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

  // The stack files the pointer of a folder that a sharing or a link exposes in
  // the folder of the app, not in that folder
  const sharedBy = kind => ({
    'folder-42': {
      sharings: kind === 'link' ? [] : ['sharing-1'],
      permissions: kind === 'link' ? ['link-1'] : []
    }
  })
  const subfolder = { _id: 'child', type: 'directory', dir_id: 'folder-42' }
  const topFolder = _id => ({ _id, type: 'directory', dir_id: ROOT_DIR_ID })

  it.each([
    [
      'a folder received in Shared with me',
      { ...personalFolder, dir_id: SHAREDWITHME_DIR_ID },
      {}
    ],
    [
      'a folder left in No longer shared',
      { ...personalFolder, dir_id: 'io.cozy.files.no-longer-shared-dir' },
      {}
    ],
    [
      'a received folder moved out of Shared with me',
      {
        ...personalFolder,
        relationships: {
          referenced_by: {
            data: [{ type: 'io.cozy.sharings', id: 'sharing-1' }]
          }
        }
      },
      {}
    ],
    ['a folder the user shares', personalFolder, sharedBy('sharing')],
    ['a subfolder of a shared folder', subfolder, sharedBy('sharing')],
    ['a folder shared by link', personalFolder, sharedBy('link')]
  ])('offers no creation in %s', (_, displayedFolder, byDocId) => {
    setup([boards], displayedFolder, [], {
      sharingContext: { byDocId },
      folders: [
        personalFolder,
        topFolder(SHAREDWITHME_DIR_ID),
        topFolder(NOLONGERSHARED_DIR_ID)
      ]
    })

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it('offers no creation while the sharings load', () => {
    setup([boards], personalFolder, [], {
      sharingContext: { allLoaded: false }
    })

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it('offers creation in a subfolder that nothing shares', () => {
    setup([boards], subfolder, [], { folders: [personalFolder] })

    fireEvent.click(screen.getByText('Boards'))

    expect(window.location.hash).toBe('#/b/new/?dir_id=child')
  })

  it('offers creation in a folder of a drive the user owns, shown in My Drive', () => {
    setup([boards], subfolder, [], {
      sharingContext: {
        byDocId: sharedBy('sharing'),
        isSharedDrive: id => id === 'folder-42'
      },
      folders: [personalFolder]
    })

    expect(screen.getByText('Boards')).toBeInTheDocument()
  })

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
      '#/b/new/?dir_id=folder-42&instance=alice.example.com&drive_id=shared-drive'
    )
  })

  describe('in My Drive, where the folders of an owned drive carry no driveId', () => {
    const withDrive = {
      ...boards,
      pointers: [
        {
          ...boards.pointers[0],
          create:
            '/#/b/new/?dir_id={dirId}&instance={instance}&drive_id={driveId}'
        }
      ]
    }
    const sharingContextValue = {
      allLoaded: true,
      sharedPaths: ['/Drive'],
      byDocId: {
        'drive-root': { sharings: ['drive-sharing'], permissions: [] }
      },
      isSharedDrive: id => id === 'drive-root',
      getSharingForSelf: id =>
        ({
          'drive-root': {
            id: 'drive-sharing',
            attributes: { drive: true, owner: true }
          }
        })[id] ?? null
    }
    const driveRoot = {
      _id: 'drive-root',
      type: 'directory',
      path: '/Drive',
      dir_id: ROOT_DIR_ID
    }
    const drivePlans = {
      _id: 'folder-42',
      type: 'directory',
      path: '/Drive/Plans',
      dir_id: 'drive-root'
    }
    const host = encodeURIComponent(window.location.host)

    it.each([
      ['the root of a drive the user owns', driveRoot],
      ['a subfolder of a drive the user owns', drivePlans]
    ])('names the drive when creating in %s', async (_, displayedFolder) => {
      setup([withDrive], displayedFolder, [], {
        sharingContext: sharingContextValue,
        folders: [driveRoot],
        folderByPath: driveRoot
      })

      fireEvent.click(await screen.findByText('Boards'))

      await waitFor(() =>
        expect(window.location.hash).toBe(
          `#/b/new/?dir_id=${displayedFolder._id}&instance=${host}&drive_id=drive-sharing`
        )
      )
    })

    it('leaves the drive empty in a personal folder', async () => {
      setup(
        [withDrive],
        {
          _id: 'folder-7',
          type: 'directory',
          path: '/Photos',
          dir_id: ROOT_DIR_ID
        },
        [],
        { sharingContext: sharingContextValue }
      )

      fireEvent.click(await screen.findByText('Boards'))

      await waitFor(() =>
        expect(window.location.hash).toBe(
          `#/b/new/?dir_id=folder-7&instance=${host}&drive_id=`
        )
      )
    })

    it('offers creation without a drive when the lookup fails', async () => {
      setup([withDrive], drivePlans, [], {
        sharingContext: sharingContextValue,
        folders: [driveRoot],
        folderByPath: new Error('offline')
      })

      fireEvent.click(await screen.findByText('Boards'))

      await waitFor(() =>
        expect(window.location.hash).toBe(
          `#/b/new/?dir_id=folder-42&instance=${host}&drive_id=`
        )
      )
    })

    it('offers creation once the sharings are loaded, and names the drive', async () => {
      const { rerenderWith } = setup([withDrive], drivePlans, [], {
        sharingContext: {
          ...sharingContextValue,
          sharedPaths: [],
          allLoaded: false,
          refresh: async () => {}
        },
        folders: [driveRoot],
        folderByPath: driveRoot
      })
      expect(screen.queryByText('Boards')).toBe(null)

      rerenderWith(sharingContextValue)
      fireEvent.click(await screen.findByText('Boards'))

      await waitFor(() =>
        expect(window.location.hash).toBe(
          `#/b/new/?dir_id=folder-42&instance=${host}&drive_id=drive-sharing`
        )
      )
    })
  })

  it('leaves the drive of a creation empty outside a shared drive', async () => {
    setup([
      {
        ...boards,
        pointers: [
          {
            ...boards.pointers[0],
            create: '/#/b/new/?dir_id={dirId}&drive_id={driveId}'
          }
        ]
      }
    ])

    fireEvent.click(screen.getByText('Boards'))

    await waitFor(() =>
      expect(window.location.hash).toBe(
        `#/b/new/?dir_id=${ROOT_DIR_ID}&drive_id=`
      )
    )
  })

  // The folder view shares the query: a refetch failing here would replace it
  // with an error page
  it('reads the owner the folder view loaded without fetching the drive again', () => {
    const { client } = setup(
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
          sharingContextValue={{ allLoaded: true, byDocId: {} }}
        >
          <CreatePointerItems
            displayedFolder={personalFolder}
            isReadOnly={false}
            onClick={jest.fn()}
          />
        </AppLike>
      )

      expect(screen.queryAllByText('Boards')).toHaveLength(count)
    }
  )
})
