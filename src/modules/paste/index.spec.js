import { executeCopy, handlePasteOperation } from './index'

// Mock dependencies
jest.mock('cozy-client/dist/models/file', () => ({
  isFile: jest.fn(),
  copy: jest.fn(),
  move: jest.fn(),
  moveRelateToSharedDrive: jest.fn()
}))

jest.mock('./utils', () => ({
  resolveNameConflictsForCut: jest.fn()
}))

jest.mock('../move/helpers', () => ({
  hasOneOfEntriesShared: jest.fn()
}))

jest.mock('../../lib/logger', () => ({
  error: jest.fn(),
  info: jest.fn()
}))

const {
  isFile,
  copy,
  move,
  moveRelateToSharedDrive
} = require('cozy-client/dist/models/file')

const { hasOneOfEntriesShared } = require('../move/helpers')
const { resolveNameConflictsForCut } = require('./utils')

describe('handlePasteOperation', () => {
  let mockClient, mockFiles, mockTargetFolder, mockSourceDirectory, mockOptions

  beforeEach(() => {
    mockClient = {
      save: jest.fn(),
      query: jest.fn(),
      collection: jest.fn(() => ({
        updateFile: jest.fn(),
        update: jest.fn().mockResolvedValue({ data: { _id: 'updated-file' } })
      }))
    }

    mockFiles = [
      {
        _id: 'file1',
        name: 'test1.txt',
        type: 'file',
        attributes: { name: 'test1.txt' }
      },
      {
        _id: 'file2',
        name: 'test2.txt',
        type: 'file',
        attributes: { name: 'test2.txt' }
      }
    ]

    mockTargetFolder = {
      _id: 'target-folder',
      name: 'Target Folder',
      path: '/Target Folder'
    }

    mockSourceDirectory = {
      _id: 'source-folder',
      name: 'Source Folder',
      path: '/Source Folder'
    }

    mockOptions = {
      showAlert: jest.fn(),
      t: jest.fn(key => key),
      sharingContext: {}
    }

    // Default mocks
    isFile.mockReturnValue(true)
    copy.mockResolvedValue({ data: { _id: 'copied-file' } })
    move.mockResolvedValue({ data: { _id: 'moved-file' } })
    moveRelateToSharedDrive.mockResolvedValue({
      moved: { _id: 'moved-shared-file' },
      deleted: null
    })
    resolveNameConflictsForCut.mockResolvedValue(mockFiles)
    hasOneOfEntriesShared.mockReturnValue(false)

    jest.clearAllMocks()
  })

  describe('Copy Operations', () => {
    it('should copy files successfully', async () => {
      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'copy',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      expect(copy).toHaveBeenCalledTimes(2)
      expect(copy).toHaveBeenCalledWith(
        mockClient,
        mockFiles[0],
        mockTargetFolder
      )
      expect(copy).toHaveBeenCalledWith(
        mockClient,
        mockFiles[1],
        mockTargetFolder
      )

      expect(result).toEqual([
        {
          success: true,
          file: { data: { _id: 'copied-file' } },
          operation: 'copy'
        },
        {
          success: true,
          file: { data: { _id: 'copied-file' } },
          operation: 'copy'
        }
      ])
    })

    it('copies a file of a shared drive with the move API', async () => {
      const createdOn = 'https://alice.mycozy.cloud'
      const sharedFile = {
        ...mockFiles[0],
        driveId: 'drive',
        cozyMetadata: { createdOn }
      }

      await handlePasteOperation(
        mockClient,
        [sharedFile],
        'copy',
        null,
        { ...mockTargetFolder, driveId: 'drive', cozyMetadata: { createdOn } },
        mockOptions
      )

      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        {
          instance: createdOn,
          file_id: sharedFile._id,
          dir_id: '',
          sharing_id: 'drive'
        },
        {
          instance: createdOn,
          sharing_id: 'drive',
          dir_id: mockTargetFolder._id
        },
        true
      )
      expect(copy).not.toHaveBeenCalled()
    })

    it('copies a personal file into a received drive and keeps the source', async () => {
      const createdOn = 'https://alice.mycozy.cloud'

      const result = await handlePasteOperation(
        mockClient,
        [mockFiles[0]],
        'copy',
        null,
        { ...mockTargetFolder, driveId: 'drive', cozyMetadata: { createdOn } },
        mockOptions
      )

      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        {
          instance: '',
          file_id: mockFiles[0]._id,
          dir_id: '',
          sharing_id: undefined
        },
        {
          instance: createdOn,
          sharing_id: 'drive',
          dir_id: mockTargetFolder._id
        },
        true
      )
      expect(move).not.toHaveBeenCalled()
      expect(result).toEqual([
        {
          success: true,
          file: { moved: { _id: 'moved-shared-file' }, deleted: null },
          operation: 'copy'
        }
      ])
    })

    it('should not resolve name conflicts for copy operations', async () => {
      await handlePasteOperation(
        mockClient,
        mockFiles,
        'copy',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      expect(resolveNameConflictsForCut).not.toHaveBeenCalled()
    })
  })

  describe('Cut Operations', () => {
    it('should move files successfully', async () => {
      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'cut',
        mockSourceDirectory,
        mockTargetFolder,
        mockOptions
      )

      expect(resolveNameConflictsForCut).toHaveBeenCalledWith(
        mockClient,
        mockFiles,
        mockTargetFolder,
        undefined
      )

      expect(move).toHaveBeenCalledTimes(2)
      expect(move).toHaveBeenCalledWith(
        mockClient,
        mockFiles[0],
        mockTargetFolder,
        { force: false }
      )
      expect(move).toHaveBeenCalledWith(
        mockClient,
        mockFiles[1],
        mockTargetFolder,
        { force: false }
      )

      expect(result).toEqual([
        {
          success: true,
          file: { data: { _id: 'moved-file' } },
          operation: 'move'
        },
        {
          success: true,
          file: { data: { _id: 'moved-file' } },
          operation: 'move'
        }
      ])
    })

    it('should use resolved names for cut operations', async () => {
      const resolvedFiles = [
        {
          ...mockFiles[0],
          needsRename: true,
          uniqueName: 'test1 (1).txt',
          attributes: { name: 'test1 (1).txt' },
          _rev: 'rev1',
          meta: { rev: 'rev1' }
        },
        {
          ...mockFiles[1],
          needsRename: false,
          uniqueName: 'test2.txt',
          attributes: { name: 'test2.txt' }
        }
      ]

      resolveNameConflictsForCut.mockResolvedValue(resolvedFiles)

      await handlePasteOperation(
        mockClient,
        mockFiles,
        'cut',
        mockSourceDirectory,
        mockTargetFolder,
        mockOptions
      )

      expect(move).toHaveBeenCalledTimes(2)
      expect(move).toHaveBeenCalledWith(
        mockClient,
        resolvedFiles[0],
        mockTargetFolder,
        { force: false }
      )
      expect(move).toHaveBeenCalledWith(
        mockClient,
        resolvedFiles[1],
        mockTargetFolder,
        { force: false }
      )
    })

    it('moves a file between federated shared drives', async () => {
      const sharedFile = {
        _id: 'shared-file',
        driveId: 'source-drive',
        name: 'shared.txt',
        type: 'file',
        cozyMetadata: { createdOn: 'https://alice.mycozy.cloud' }
      }
      const sharedTarget = {
        _id: 'target-folder',
        driveId: 'destination-drive',
        name: 'Target Folder',
        path: '/Target Folder',
        cozyMetadata: { createdOn: 'https://charlie.mycozy.cloud' }
      }
      resolveNameConflictsForCut.mockResolvedValue([sharedFile])

      const result = await handlePasteOperation(
        mockClient,
        [sharedFile],
        'cut',
        mockSourceDirectory,
        sharedTarget,
        mockOptions
      )

      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        {
          instance: 'https://alice.mycozy.cloud',
          file_id: 'shared-file',
          dir_id: '',
          sharing_id: 'source-drive'
        },
        {
          instance: 'https://charlie.mycozy.cloud',
          sharing_id: 'destination-drive',
          dir_id: 'target-folder'
        },
        false
      )
      expect(move).not.toHaveBeenCalled()
      expect(result).toEqual([
        {
          success: true,
          file: {
            moved: { _id: 'moved-shared-file' },
            deleted: null
          },
          operation: 'move'
        }
      ])
    })

    it('takes the shared drive instance from its sharing when the root has no createdOn', async () => {
      const sharedDriveRoot = {
        _id: 'shared-drive-root',
        driveId: 'drive-1',
        name: 'Shared drive',
        path: '/Shared drive'
      }
      mockClient.fetchQueryAndGetFromState = jest.fn().mockResolvedValue({
        data: {
          members: [
            { status: 'owner', instance: 'https://alice.mycozy.cloud' },
            { status: 'ready', instance: 'https://bob.mycozy.cloud' }
          ]
        }
      })
      resolveNameConflictsForCut.mockResolvedValue([mockFiles[0]])

      await handlePasteOperation(
        mockClient,
        [mockFiles[0]],
        'cut',
        mockSourceDirectory,
        sharedDriveRoot,
        mockOptions
      )

      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        { instance: '', file_id: 'file1', dir_id: '', sharing_id: undefined },
        {
          instance: 'https://alice.mycozy.cloud',
          sharing_id: 'drive-1',
          dir_id: 'shared-drive-root'
        },
        false
      )
    })
  })

  describe('Sharing Context', () => {
    it('should handle shared files with sharing context', async () => {
      hasOneOfEntriesShared.mockReturnValue(true)

      const sharingContext = {
        showMoveValidationModal: jest.fn(),
        hideMoveValidationModal: jest.fn()
      }

      mockOptions.sharingContext = sharingContext

      await handlePasteOperation(
        mockClient,
        mockFiles,
        'cut',
        mockSourceDirectory,
        mockTargetFolder,
        mockOptions
      )

      // Should still process files normally
      expect(move).toHaveBeenCalledTimes(2)
    })

    it('should handle files without sharing context when shared', async () => {
      hasOneOfEntriesShared.mockReturnValue(true)

      // No sharing context provided
      delete mockOptions.sharingContext

      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'cut',
        mockSourceDirectory,
        mockTargetFolder,
        mockOptions
      )

      // Should still process files
      expect(result).toHaveLength(2)
      expect(move).toHaveBeenCalledTimes(2)
    })
  })

  describe('Nextcloud Integration', () => {
    it('should handle Nextcloud files', async () => {
      const nextcloudFiles = [
        {
          _id: 'nextcloud-file',
          name: 'nextcloud.txt',
          type: 'file',
          attributes: { name: 'nextcloud.txt' },
          cozyMetadata: { sourceAccount: 'nextcloud-account' }
        }
      ]

      await handlePasteOperation(
        mockClient,
        nextcloudFiles,
        'copy',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      expect(copy).toHaveBeenCalledWith(
        mockClient,
        nextcloudFiles[0],
        mockTargetFolder
      )
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty files array', async () => {
      const result = await handlePasteOperation(
        mockClient,
        [],
        'copy',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      expect(result).toEqual([])
      expect(copy).not.toHaveBeenCalled()
      expect(move).not.toHaveBeenCalled()
    })

    it('should handle null files array', async () => {
      await expect(
        handlePasteOperation(
          mockClient,
          null,
          'copy',
          null, // sourceDirectory
          mockTargetFolder,
          mockOptions
        )
      ).rejects.toThrow('processedFiles is not iterable')

      expect(copy).not.toHaveBeenCalled()
    })

    it('should handle invalid operation type', async () => {
      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'invalid-operation',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      // Should default to no operation
      expect(result).toEqual([])
      expect(copy).not.toHaveBeenCalled()
      expect(move).not.toHaveBeenCalled()
    })

    it('should handle missing target folder', async () => {
      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'copy',
        null, // sourceDirectory
        null, // targetFolder
        mockOptions
      )

      // Should return error results for each file
      expect(result).toHaveLength(2)
      expect(result[0].success).toBe(false)
      expect(result[1].success).toBe(false)
      expect(result[0].error).toBeInstanceOf(Error)
      expect(result[1].error).toBeInstanceOf(Error)
      expect(copy).toHaveBeenCalledTimes(2)
    })

    it('should handle missing options', async () => {
      const result = await handlePasteOperation(
        mockClient,
        mockFiles,
        'copy',
        null, // sourceDirectory
        mockTargetFolder
      )

      // Should still work without options
      expect(result).toHaveLength(2)
      expect(copy).toHaveBeenCalledTimes(2)
    })
  })

  describe('Mixed File Types', () => {
    it('should handle both files and folders', async () => {
      const mixedFiles = [
        {
          _id: 'file1',
          name: 'test.txt',
          type: 'file',
          attributes: { name: 'test.txt' }
        },
        {
          _id: 'folder1',
          name: 'Test Folder',
          type: 'directory',
          attributes: { name: 'Test Folder' }
        }
      ]

      isFile.mockImplementation(item => item.type === 'file')

      const result = await handlePasteOperation(
        mockClient,
        mixedFiles,
        'copy',
        null, // sourceDirectory
        mockTargetFolder,
        mockOptions
      )

      expect(copy).toHaveBeenCalledTimes(1)
      expect(result).toHaveLength(1)
      expect(result.every(r => r.success)).toBe(true)
    })
  })
})

describe('executeCopy', () => {
  const client = {}
  const folder = { _id: 'folder', name: 'Folder' }
  const file = { _id: 'file', name: 'file.txt', type: 'file' }

  beforeEach(() => {
    jest.clearAllMocks()
    isFile.mockReturnValue(true)
  })

  it('copies a file of a shared drive with the move API', async () => {
    const createdOn = 'https://alice.mycozy.cloud'
    await executeCopy(
      client,
      { ...file, driveId: 'drive', cozyMetadata: { createdOn } },
      { ...folder, driveId: 'drive', cozyMetadata: { createdOn } }
    )

    expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
      client,
      { instance: createdOn, file_id: 'file', dir_id: '', sharing_id: 'drive' },
      { instance: createdOn, sharing_id: 'drive', dir_id: 'folder' },
      true
    )
    expect(copy).not.toHaveBeenCalled()
  })

  it('copies a personal file into a shared drive with the move API', async () => {
    const createdOn = 'https://alice.mycozy.cloud'
    await executeCopy(client, file, {
      ...folder,
      driveId: 'drive',
      cozyMetadata: { createdOn }
    })

    expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
      client,
      { instance: '', file_id: 'file', dir_id: '', sharing_id: undefined },
      { instance: createdOn, sharing_id: 'drive', dir_id: 'folder' },
      true
    )
    expect(copy).not.toHaveBeenCalled()
  })

  it('copies a file of a shared drive into the personal drive with the move API', async () => {
    const createdOn = 'https://alice.mycozy.cloud'
    await executeCopy(
      client,
      { ...file, driveId: 'drive', cozyMetadata: { createdOn } },
      folder
    )

    expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
      client,
      { instance: createdOn, file_id: 'file', dir_id: '', sharing_id: 'drive' },
      { instance: '', sharing_id: undefined, dir_id: 'folder' },
      true
    )
    expect(copy).not.toHaveBeenCalled()
  })

  it('copies a file of the personal drive with the copy API', async () => {
    await executeCopy(client, file, folder)

    expect(copy).toHaveBeenCalledWith(client, file, folder)
    expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
  })
})
