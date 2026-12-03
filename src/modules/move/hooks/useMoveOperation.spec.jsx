import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React, { useState } from 'react'

import CozyClient, { CozyProvider } from 'cozy-client'
import { SharingContext } from 'cozy-sharing'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'

import { useMoveOperation } from './useMoveOperation'
import { TestI18n } from 'test/components/AppLike'

jest.mock('@/lib/logger', () => ({ warn: jest.fn() }))
jest.mock('@/modules/move/MoveOutsideSharedFolderModal', () => ({
  MoveOutsideSharedFolderModal: ({ onConfirm }) => (
    <button onClick={onConfirm}>Confirm leaving the share</button>
  )
}))
jest.mock('@/modules/move/MoveInsideSharedFolderModal', () => ({
  MoveInsideSharedFolderModal: ({ onConfirm }) => (
    <button onClick={onConfirm}>Confirm entering the share</button>
  )
}))
jest.mock('cozy-client', () => ({
  __esModule: true,
  ...jest.requireActual('cozy-client'),
  // The installed wrapper leaves an unhandled rejection on its .then branch.
  cancelable: promise => Object.assign(promise, { cancel: jest.fn() })
}))

const destination = {
  _id: 'destination',
  _type: 'io.cozy.files',
  type: 'directory',
  name: 'Destination',
  path: '/Destination'
}
const sources = ['first', 'second'].map(id => ({
  _id: id,
  _type: 'io.cozy.files',
  type: 'file',
  name: `${id}.txt`,
  dir_id: 'source',
  path: `/Source/${id}.txt`
}))

function MoveOperationView({ entries, target }) {
  const [closed, setClosed] = useState(false)
  const [success, setSuccess] = useState(null)
  const operation = useMoveOperation({
    entries,
    currentFolder: { _id: 'source' },
    onClose: () => setClosed(true),
    onSuccess: (folder, movedEntries, trashedFiles) =>
      setSuccess({ folder, movedEntries, trashedFiles })
  })

  return (
    <>
      {closed ? (
        <p>Closed</p>
      ) : (
        <>
          <p>
            Pending:{' '}
            {operation.remainingEntries.map(item => item.name).join(', ')}
          </p>
          <p>Destination locked: {String(operation.isDestinationLocked)}</p>
          <button
            disabled={operation.isMoveInProgress}
            onClick={() => operation.onConfirm(target)}
          >
            Move
          </button>
          <button
            disabled={operation.isMoveInProgress}
            onClick={operation.onClose}
          >
            Close picker
          </button>
          {operation.confirmationDialogs}
        </>
      )}
      {success && (
        <>
          <p>
            Moved: {success.movedEntries.map(item => item.name).join(', ')} to{' '}
            {success.folder.name}
          </p>
          <p>Replaced: {success.trashedFiles.join(', ')}</p>
          <p>
            Drives:{' '}
            {success.movedEntries.map(item => item.driveId ?? 'none').join()}
          </p>
        </>
      )}
    </>
  )
}

function setup({
  entries = sources,
  failedIds = new Set(),
  conflict = null,
  ownedDrive = null,
  target = destination
} = {}) {
  const documents = new Map(entries.map(item => [item._id, { ...item }]))
  if (conflict) documents.set(conflict._id, { ...conflict })
  const isInOwnedDrive = path =>
    !!ownedDrive && !!path?.startsWith(`${ownedDrive.path}/`)
  const client = new CozyClient({ uri: 'https://alice.example' })
  const drivesMoves = []
  const nextcloudMoves = []
  const collection = {
    updateFileMetadata: async (id, attributes) => {
      if (failedIds.has(id)) throw new Error('Move unavailable')
      const file = documents.get(id)
      const targetPath =
        attributes.dir_id === target._id ? `${target.path}/${file.name}` : null
      if (isInOwnedDrive(file.path) !== isInOwnedDrive(targetPath))
        throw Object.assign(new Error('Use the shared drive move route'), {
          status: 422
        })
      const existing = [...documents.values()].find(
        item =>
          item._id !== id &&
          !item.trashed &&
          item.dir_id === attributes.dir_id &&
          item.name === file.name
      )
      if (existing)
        throw Object.assign(new Error('Name conflict'), { status: 409 })
      const updated = { ...file, ...attributes, _rev: '2-moved' }
      documents.set(id, updated)
      return { data: updated }
    },
    statByPath: async path => ({
      data: [...documents.values()].find(
        item =>
          `${target.path}/${item.name}` === path &&
          item.dir_id === target._id &&
          !item.trashed
      )
    }),
    destroy: async file => {
      documents.set(file._id, { ...file, trashed: true })
      return { data: file }
    },
    moveRelateToSharedDrive: async (source, dest) => {
      drivesMoves.push({ source, dest })
      const file = documents.get(source.file_id)
      if (failedIds.has(source.file_id)) throw new Error('Move unavailable')
      const isNameTaken = [...documents.values()].some(
        item =>
          item._id !== file._id &&
          item.dir_id === dest.dir_id &&
          item.name === file.name
      )
      const name = isNameTaken ? `Renamed ${file.name}` : file.name
      const updated = { ...file, name, dir_id: dest.dir_id }
      documents.set(source.file_id, updated)
      return { data: updated }
    },
    moveFromCozy: async (to, file) => {
      nextcloudMoves.push({ file: file._id, to: to._id })
    },
    moveToCozy: async (file, to) => {
      nextcloudMoves.push({ file: file._id, to: to._id })
    }
  }
  // The in-memory collection replaces the server, not the move model or controller.
  client.collection = () => collection
  client.query = async () => ({ data: target })
  client.fetchQueryAndGetFromState = async () => ({ data: [ownedDrive] })
  const sharingContext = {
    sharedPaths: ownedDrive ? [ownedDrive.path] : [],
    byDocId: {},
    getSharedParentPath: path =>
      isInOwnedDrive(path) ? ownedDrive.path : null,
    getSharingForSelf: id =>
      id === ownedDrive?._id
        ? { id: 'drive-sharing', attributes: { drive: true, owner: true } }
        : null,
    hasSharedParent: isInOwnedDrive,
    refresh: () => null
  }

  render(
    <CozyProvider client={client}>
      <TestI18n>
        <SharingContext.Provider value={sharingContext}>
          <AlertProvider>
            <MoveOperationView entries={entries} target={target} />
          </AlertProvider>
        </SharingContext.Provider>
      </TestI18n>
    </CozyProvider>
  )
  return { documents, failedIds, drivesMoves, nextcloudMoves }
}

describe('useMoveOperation', () => {
  it('keeps successful moves in place and retries only the pending file', async () => {
    const { documents, failedIds } = setup({ failedIds: new Set(['second']) })
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))

    await screen.findByText('Moved: 1. Failed: 1.')
    expect(screen.getByText('Pending: second.txt')).toBeInTheDocument()
    expect(screen.getByText('Destination locked: true')).toBeInTheDocument()
    expect(screen.queryByText('Closed')).toBe(null)
    const firstMoved = documents.get('first')
    expect(firstMoved.dir_id).toBe('destination')
    expect(documents.get('second').dir_id).toBe('source')

    failedIds.clear()
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))
    await screen.findByText('Closed')
    expect(
      screen.getByText('Moved: first.txt, second.txt to Destination')
    ).toBeInTheDocument()
    expect(documents.get('first')).toBe(firstMoved)
    expect(documents.get('second').dir_id).toBe('destination')
  })

  it('closes after a partial success without rolling back or reporting the failed file as moved', async () => {
    const { documents } = setup({ failedIds: new Set(['second']) })
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))
    await screen.findByText('Moved: 1. Failed: 1.')
    fireEvent.click(screen.getByRole('button', { name: 'Close picker' }))

    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(
      screen.getByText('Moved: first.txt to Destination')
    ).toBeInTheDocument()
    expect(documents.get('first').dir_id).toBe('destination')
    expect(documents.get('second').dir_id).toBe('source')
  })

  it('preserves the move model replacement and the replaced ID in the success notification', async () => {
    const conflict = {
      ...sources[0],
      _id: 'conflict',
      id: 'conflict',
      dir_id: 'destination'
    }
    const { documents } = setup({ entries: [sources[0]], conflict })
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))

    await waitFor(() =>
      expect(screen.queryByText('Closed')).toBeInTheDocument()
    )
    expect(documents.get('conflict').trashed).toBe(true)
    expect(documents.get('first').dir_id).toBe('destination')
    expect(
      screen.getByText('Moved: first.txt to Destination')
    ).toBeInTheDocument()
    expect(screen.getByText('Replaced: conflict')).toBeInTheDocument()
  })

  it('moves a file out of a shared drive the user owns through the drive route', async () => {
    const ownedDrive = {
      _id: 'drive-root',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Drive',
      path: '/Drive'
    }
    const note = {
      _id: 'note',
      _type: 'io.cozy.files',
      type: 'file',
      name: 'note.txt',
      dir_id: ownedDrive._id,
      path: '/Drive/note.txt'
    }
    const { documents, drivesMoves } = setup({ entries: [note], ownedDrive })
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Confirm leaving the share' })
    )

    await screen.findByText('Closed')
    expect(drivesMoves).toEqual([
      {
        source: {
          instance: 'https://alice.example',
          file_id: 'note',
          dir_id: '',
          sharing_id: 'drive-sharing'
        },
        dest: { instance: '', sharing_id: undefined, dir_id: 'destination' }
      }
    ])
    expect(documents.get('note').dir_id).toBe('destination')
    expect(screen.getByText('Drives: drive-sharing')).toBeInTheDocument()
  })

  it.each([
    ['its root', { target: destination }],
    [
      'a subfolder',
      {
        target: {
          ...destination,
          _id: 'other-subfolder',
          path: '/Destination/Other'
        }
      }
    ]
  ])(
    'keeps both files when a name is taken in %s of a shared drive the user owns',
    async (_, { target }) => {
      const note = {
        _id: 'note',
        _type: 'io.cozy.files',
        type: 'file',
        name: 'note.txt',
        dir_id: 'subfolder',
        path: '/Destination/Subfolder/note.txt'
      }
      const conflict = { ...note, _id: 'conflict', dir_id: target._id }
      const { documents, drivesMoves } = setup({
        entries: [note],
        ownedDrive: destination,
        conflict,
        target
      })
      fireEvent.click(screen.getByRole('button', { name: 'Move' }))

      await screen.findByText('Closed')
      expect(drivesMoves).toHaveLength(1)
      expect(documents.get('conflict')).toEqual(conflict)
      expect(documents.get('note')).toMatchObject({
        name: 'Renamed note.txt',
        dir_id: target._id
      })
    }
  )

  it('retries a failed file inside a shared drive the user owns', async () => {
    const entries = ['first', 'second'].map(id => ({
      _id: id,
      _type: 'io.cozy.files',
      type: 'file',
      name: `${id}.txt`,
      dir_id: 'subfolder',
      path: `/Destination/Subfolder/${id}.txt`
    }))
    const { documents, failedIds, drivesMoves } = setup({
      entries,
      ownedDrive: destination,
      failedIds: new Set(['second'])
    })
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))
    await screen.findByText('Moved: 1. Failed: 1.')

    failedIds.clear()
    fireEvent.click(screen.getByRole('button', { name: 'Move' }))

    await screen.findByText('Closed')
    expect(drivesMoves.map(({ source }) => source.file_id)).toEqual([
      'first',
      'second',
      'second'
    ])
    expect(documents.get('second').dir_id).toBe('destination')
  })

  describe('with Nextcloud', () => {
    const ownedDrive = {
      _id: 'drive-root',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Drive',
      path: '/Drive'
    }
    const localFile = {
      _id: 'note',
      _type: 'io.cozy.files',
      type: 'file',
      name: 'note.txt',
      dir_id: 'source',
      path: '/Source/note.txt'
    }
    const nextcloudFolder = {
      _id: 'nextcloud-folder',
      _type: 'io.cozy.remote.nextcloud.files',
      type: 'directory',
      name: 'Remote',
      path: '/Remote'
    }

    it.each([
      [
        'a file of a shared drive the user owns to Nextcloud',
        {
          entry: { ...localFile, path: '/Drive/note.txt' },
          target: nextcloudFolder,
          warning: 'Confirm leaving the share'
        }
      ],
      [
        'a file to a Nextcloud folder at a path inside an owned drive',
        {
          entry: localFile,
          target: { ...nextcloudFolder, path: '/Drive/Remote' },
          warning: 'Confirm entering the share'
        }
      ],
      [
        'a Nextcloud file at a path inside an owned drive',
        {
          entry: {
            ...localFile,
            _type: 'io.cozy.remote.nextcloud.files',
            path: '/Drive/note.txt'
          },
          target: destination,
          warning: 'Confirm leaving the share'
        }
      ]
    ])('moves %s through Nextcloud', async (_, { entry, target, warning }) => {
      const { drivesMoves, nextcloudMoves } = setup({
        entries: [entry],
        ownedDrive,
        target
      })
      fireEvent.click(screen.getByRole('button', { name: 'Move' }))
      fireEvent.click(await screen.findByRole('button', { name: warning }))

      await screen.findByText('Closed')
      expect(drivesMoves).toEqual([])
      expect(nextcloudMoves).toEqual([{ file: 'note', to: target._id }])
    })
  })
})
