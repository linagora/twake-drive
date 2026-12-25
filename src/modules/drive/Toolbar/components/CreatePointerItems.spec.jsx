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

const setup = (
  apps,
  displayedFolder = null,
  sharings = [],
  { sharingContextValue, folderByPath } = {}
) => {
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
  if (folderByPath) {
    jest
      .spyOn(client, 'fetchQueryAndGetFromState')
      .mockResolvedValue({ data: [folderByPath] })
  }
  const tree = context => (
    <AppLike client={client} sharingContextValue={context}>
      <Routes>
        <Route
          path="/:space?/:driveId?"
          element={
            <CreatePointerItems
              displayedFolder={displayedFolder}
              isReadOnly={false}
              onClick={jest.fn()}
            />
          }
        />
      </Routes>
    </AppLike>
  )
  const { rerender } = render(tree(sharingContextValue))
  return { rerenderWith: context => rerender(tree(context)) }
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
    setup(
      [
        {
          ...boards,
          pointers: [
            {
              ...boards.pointers[0],
              create:
                '/#/b/new/?dir_id={dirId}&instance={instance}&drive_id={driveId}'
            }
          ]
        }
      ],
      { _id: 'folder-42', driveId: 'shared-drive' },
      [sharing]
    )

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
      sharedPaths: ['/Drive', '/Notes'],
      getSharingForSelf: id =>
        ({
          'drive-root': {
            id: 'drive-sharing',
            attributes: { drive: true, owner: true }
          },
          notes: { id: 'notes-sharing', attributes: { owner: true } }
        })[id] ?? null
    }
    const host = encodeURIComponent(window.location.host)

    it.each([
      [
        'the root of a drive the user owns',
        { _id: 'drive-root', path: '/Drive' }
      ],
      [
        'a subfolder of a drive the user owns',
        { _id: 'folder-42', path: '/Drive/Plans' }
      ]
    ])('names the drive when creating in %s', async (_, displayedFolder) => {
      setup([withDrive], displayedFolder, [], {
        sharingContextValue,
        folderByPath: { _id: 'drive-root', path: '/Drive' }
      })

      fireEvent.click(await screen.findByText('Boards'))

      expect(window.location.hash).toBe(
        `#/b/new/?dir_id=${displayedFolder._id}&instance=${host}&drive_id=drive-sharing`
      )
    })

    it.each([
      ['a personal folder', { _id: 'folder-7', path: '/Photos' }],
      [
        'a folder shared without being a drive',
        { _id: 'notes', path: '/Notes' }
      ]
    ])('leaves the drive empty in %s', async (_, displayedFolder) => {
      setup([withDrive], displayedFolder, [], { sharingContextValue })

      fireEvent.click(await screen.findByText('Boards'))

      expect(window.location.hash).toBe(
        `#/b/new/?dir_id=${displayedFolder._id}&instance=${host}&drive_id=`
      )
    })

    it('looks for the drive again once the sharings are loaded', async () => {
      const { rerenderWith } = setup(
        [withDrive],
        { _id: 'folder-42', path: '/Drive/Plans' },
        [],
        {
          sharingContextValue: { ...sharingContextValue, sharedPaths: [] },
          folderByPath: { _id: 'drive-root', path: '/Drive' }
        }
      )
      await screen.findByText('Boards')

      rerenderWith(sharingContextValue)
      fireEvent.click(await screen.findByText('Boards'))

      expect(window.location.hash).toBe(
        `#/b/new/?dir_id=folder-42&instance=${host}&drive_id=drive-sharing`
      )
    })
  })

  it('leaves the drive of a creation empty outside a shared drive', () => {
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

    expect(window.location.hash).toBe(
      `#/b/new/?dir_id=${ROOT_DIR_ID}&drive_id=`
    )
  })

  it('does not offer document creation while the shared drive folder is loading', () => {
    window.location.hash = '#/shareddrive/drive-42'
    setup([boards])

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it('does not offer creation in a shared drive whose owner is not known yet', () => {
    setup([boards], { _id: 'folder-42', driveId: 'shared-drive' })

    expect(screen.queryByText('Boards')).toBe(null)
  })

  it('offers nothing when Drive knows no pointer, as with drive.docs-v2.enabled off', () => {
    setup([])

    expect(screen.queryByText('Boards')).toBe(null)
  })
})
