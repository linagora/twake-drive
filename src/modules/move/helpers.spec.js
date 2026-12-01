import CozyClient from 'cozy-client'
import { move } from 'cozy-client/dist/models/file'

import {
  cancelMove,
  computeNextcloudMoveDirections,
  getMoveDestinationDisabledReason,
  hasOneOfEntriesShared,
  isDirectoryItem,
  isMoveBrowserItem,
  isMoveDestination,
  isMoveDestinationFolder
} from '@/modules/move/helpers'

jest.mock('cozy-client/dist/models/file', () => ({
  ...jest.requireActual('cozy-client/dist/models/file'),
  move: jest.fn()
}))
jest.mock('cozy-stack-client')

const getSpy = jest.fn().mockResolvedValue({
  data: { id: 'fakeDoc', _type: 'io.cozy.files' }
})
const refreshSpy = jest.fn()
const restoreSpy = jest.fn()
const collectionSpy = jest.fn(() => ({
  get: getSpy,
  restore: restoreSpy
}))
const mockClient = new CozyClient({
  stackClient: {
    collection: collectionSpy,
    on: jest.fn()
  }
})
const t = x => x
const showAlert = jest.fn()

describe('cancelMove', () => {
  const defaultEntries = [
    {
      _id: 'bill_201901',
      dir_id: 'bills',
      name: 'bill_201901.pdf'
    },
    {
      _id: 'bill_201902',
      dir_id: 'bills',
      name: 'bill_201902.pdf'
    },
    // shared file:
    {
      _id: 'bill_201903',
      dir_id: 'bills',
      name: 'bill_201903.pdf'
    }
  ]
  const setup = async ({
    entries = defaultEntries,
    trashedFiles = []
  } = {}) => {
    return cancelMove({
      client: mockClient,
      entries: entries,
      trashedFiles: trashedFiles,
      showAlert,
      t,
      registerCancelable: promise => promise,
      refreshSharing: refreshSpy
    })
  }

  it('should move items back to their previous location', async () => {
    await setup()

    expect(move).toHaveBeenCalledWith(mockClient, defaultEntries[0], {
      _id: 'bills'
    })
    expect(move).toHaveBeenCalledWith(mockClient, defaultEntries[1], {
      _id: 'bills'
    })
    expect(restoreSpy).not.toHaveBeenCalled()
    expect(refreshSpy).toHaveBeenCalled()
  })

  it('should restore files that have been trashed due to conflicts', async () => {
    await setup({
      entries: [],
      trashedFiles: ['trashed-1', 'trashed-2']
    })

    expect(collectionSpy).toHaveBeenCalledWith('io.cozy.files', {})
    expect(restoreSpy).toHaveBeenCalledWith('trashed-1')
    expect(restoreSpy).toHaveBeenCalledWith('trashed-2')
    expect(refreshSpy).toHaveBeenCalled()
  })
})

describe('computeNextcloudMoveDirections', () => {
  const nextcloudEntry = { _type: 'io.cozy.remote.nextcloud.files' }
  const cozyEntry = { _type: 'io.cozy.files' }

  it.each([
    [nextcloudEntry, cozyEntry, true, false],
    [cozyEntry, nextcloudEntry, false, true],
    [cozyEntry, cozyEntry, false, false]
  ])(
    'computes the Nextcloud move directions',
    (
      folder,
      sourceEntry,
      isMovingInsideNextcloud,
      isMovingOutsideNextcloud
    ) => {
      expect(computeNextcloudMoveDirections(folder, sourceEntry)).toEqual({
        isMovingInsideNextcloud,
        isMovingOutsideNextcloud
      })
    }
  )
})

describe('hasOneOfEntriesShared', () => {
  it('should return false if entries are not shared', () => {
    const entries = [{ _id: '1' }, { _id: '2' }, { _id: '3' }]
    const byDocId = {}
    expect(hasOneOfEntriesShared(entries, byDocId)).toBe(false)
  })

  it('should return false if all entries are only shared by link', () => {
    const entries = [{ _id: '1' }, { _id: '2' }, { _id: '3' }]
    const byDocId = {
      1: { permissions: ['permission1'], sharings: [] },
      2: { permissions: ['permission2'], sharings: [] }
    }
    expect(hasOneOfEntriesShared(entries, byDocId)).toBe(false)
  })

  it('should return true if at least one entry is shared', () => {
    const entries = [{ _id: '1' }, { _id: '2' }, { _id: '3' }]
    const byDocId = {
      2: { permissions: [], sharings: ['sharingId'] }
    }
    expect(hasOneOfEntriesShared(entries, byDocId)).toBe(true)
  })
})

describe('isDirectoryItem', () => {
  it('returns true for directory items and false for files or null', () => {
    expect(isDirectoryItem({ type: 'directory' })).toBe(true)
    expect(isDirectoryItem({ type: 'file' })).toBe(false)
    expect(isDirectoryItem(null)).toBe(false)
    expect(isDirectoryItem(undefined)).toBe(false)
  })
})

describe('isMoveBrowserItem', () => {
  it('returns true for local directories and files', () => {
    expect(
      isMoveBrowserItem({ _type: 'io.cozy.files', type: 'directory' })
    ).toBe(true)
    expect(isMoveBrowserItem({ _type: 'io.cozy.files', type: 'file' })).toBe(
      true
    )
  })

  it('returns false for non-local, nextcloud, or owned-drive items', () => {
    expect(isMoveBrowserItem(null)).toBe(false)
    expect(
      isMoveBrowserItem({
        _type: 'io.cozy.remote.nextcloud.files',
        type: 'file'
      })
    ).toBe(false)
    expect(
      isMoveBrowserItem({
        _type: 'io.cozy.files',
        type: 'file',
        cozyMetadata: { createdByApp: 'nextcloud' }
      })
    ).toBe(false)
    expect(
      isMoveBrowserItem({
        _type: 'io.cozy.files',
        type: 'file',
        driveOwner: true
      })
    ).toBe(false)
  })
})

describe('isMoveDestinationFolder', () => {
  it('returns true only for local directories', () => {
    expect(
      isMoveDestinationFolder({ _type: 'io.cozy.files', type: 'directory' })
    ).toBe(true)
    expect(
      isMoveDestinationFolder({ _type: 'io.cozy.files', type: 'file' })
    ).toBe(false)
    expect(
      isMoveDestinationFolder({
        _type: 'io.cozy.files',
        type: 'directory',
        driveOwner: true
      })
    ).toBe(false)
  })
})

describe('organization drives as destinations', () => {
  const orgDrive = {
    _id: 'org-drive-root',
    _type: 'io.cozy.files',
    type: 'directory',
    driveId: 'org-sharing',
    orgDrive: true,
    driveOwner: false
  }
  const entries = [{ _id: 'file-id', type: 'file', dir_id: 'source' }]

  it('lists an organization drive and accepts it as a destination', () => {
    expect(isMoveBrowserItem(orgDrive)).toBe(true)
    expect(isMoveDestination(orgDrive, entries, () => true)).toBe(true)
  })

  it('disables an organization drive the user can only read', () => {
    const hasWriteAccess = (id, driveId) =>
      !(id === orgDrive._id && driveId === orgDrive.driveId)

    expect(
      getMoveDestinationDisabledReason(orgDrive, entries, hasWriteAccess)
    ).toBe('Move.destinationReadOnly')
  })
})
