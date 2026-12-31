import {
  executeCopy,
  executeMove,
  handlePasteOperation,
  makeOwnedDriveLookup
} from './index'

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
  let mockClient, mockFiles, mockTargetFolder, mockOptions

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
        path: '/Team/shared.txt',
        type: 'file',
        cozyMetadata: { createdOn: 'https://alice.mycozy.cloud' }
      }
      const sharedTarget = {
        _id: 'target-folder',
        driveId: 'destination-drive',
        name: 'Target Folder',
        path: '/Team/Inbox',
        cozyMetadata: { createdOn: 'https://charlie.mycozy.cloud' }
      }
      resolveNameConflictsForCut.mockResolvedValue([sharedFile])

      mockOptions.sharingContext = {
        byDocId: {},
        getSharedParentPath: () => '/Team',
        hasSharedParent: () => true
      }
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _target, confirm) => confirm()
      )

      const result = await handlePasteOperation(
        mockClient,
        [sharedFile],
        'cut',
        sharedTarget,
        mockOptions
      )

      expect(mockOptions.showMoveValidationModal).toHaveBeenCalledWith(
        'moveInside',
        [sharedFile],
        sharedTarget,
        expect.any(Function),
        expect.any(Function)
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

  describe('Shared drives the user owns', () => {
    const driveRoot = { _id: 'drive-root', path: '/Drive' }
    const plainShareRoot = { _id: 'plain-root', path: '/Drive/Plain' }
    const nestedDriveRoot = { _id: 'nested-root', path: '/Drive/Nested' }

    // Same lookup as cozy-sharing: the first shared path that is a prefix
    const setupOwnedDrive = sharedPaths => {
      mockClient.getStackClient = () => ({ uri: 'https://alice.example' })
      mockClient.fetchQueryAndGetFromState = jest.fn(
        async ({ definition }) => ({
          data: [driveRoot, plainShareRoot, nestedDriveRoot].filter(
            folder => folder.path === definition.selector.path
          )
        })
      )
      return {
        byDocId: {},
        sharedPaths,
        getSharedParentPath: path =>
          sharedPaths.find(sharedPath => path.startsWith(`${sharedPath}/`)) ??
          null,
        hasSharedParent: path =>
          sharedPaths.some(sharedPath => path.startsWith(`${sharedPath}/`)),
        getSharingForSelf: id =>
          id === driveRoot._id
            ? { id: 'drive-sharing', attributes: { drive: true, owner: true } }
            : id === plainShareRoot._id
              ? { id: 'plain-sharing', attributes: { owner: true } }
              : id === nestedDriveRoot._id
                ? {
                    id: 'nested-sharing',
                    attributes: { drive: true, owner: true }
                  }
                : null
      }
    }

    const cut = async (files, targetFolder, sharingContext) => {
      resolveNameConflictsForCut.mockResolvedValue(files)
      return handlePasteOperation(mockClient, files, 'cut', targetFolder, {
        ...mockOptions,
        sharingContext
      })
    }

    it('moves every cut file out of the drive through the drive route, looking the drive up once', async () => {
      const sharingContext = setupOwnedDrive([driveRoot.path])
      const ownedFiles = mockFiles.map(file => ({
        ...file,
        path: `/Drive/${file.name}`
      }))

      await cut(ownedFiles, mockTargetFolder, sharingContext)

      expect(move).not.toHaveBeenCalled()
      for (const file of ownedFiles) {
        expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
          mockClient,
          {
            instance: 'https://alice.example',
            file_id: file._id,
            dir_id: '',
            sharing_id: 'drive-sharing'
          },
          { instance: '', sharing_id: undefined, dir_id: 'target-folder' },
          false
        )
      }
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['cancels a move that is not confirmed', false],
      ['keeps running a confirmed move that is cancelled', true]
    ])('%s', async (_, isConfirmed) => {
      const sharingContext = setupOwnedDrive([driveRoot.path])
      const ownedFile = { ...mockFiles[0], path: '/Drive/test1.txt' }
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _folder, onConfirm, onCancel) => {
          if (isConfirmed) onConfirm()
          onCancel()
        }
      )

      const [result] = await cut(
        [ownedFile],
        { ...mockTargetFolder, path: '/Target' },
        sharingContext
      )

      expect(result.success).toBe(isConfirmed)
      expect(moveRelateToSharedDrive).toHaveBeenCalledTimes(isConfirmed ? 1 : 0)
    })

    it('moves none of the files when the confirmation is cancelled', async () => {
      const sharingContext = setupOwnedDrive([driveRoot.path])
      const ownedFiles = mockFiles.map(file => ({
        ...file,
        path: `/Drive/${file.name}`
      }))
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _folder, _onConfirm, onCancel) => onCancel()
      )

      const results = await cut(
        ownedFiles,
        { ...mockTargetFolder, path: '/Target' },
        sharingContext
      )

      expect(results.map(result => result.success)).toEqual(
        ownedFiles.map(() => false)
      )
      expect(move).not.toHaveBeenCalled()
      expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
    })

    it('asks before moving into a drive nested in the drive of the file', async () => {
      const sharingContext = setupOwnedDrive([
        driveRoot.path,
        nestedDriveRoot.path
      ])
      const ownedFile = { ...mockFiles[0], path: '/Drive/test1.txt' }
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _folder, _onConfirm, onCancel) => onCancel()
      )

      await cut(
        [ownedFile],
        { ...nestedDriveRoot, name: 'Nested' },
        sharingContext
      )

      expect(mockOptions.showMoveValidationModal).toHaveBeenCalledWith(
        'moveInside',
        [ownedFile],
        expect.objectContaining({ _id: 'nested-root' }),
        expect.any(Function),
        expect.any(Function)
      )
      expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
    })

    it('asks before moving any file when a later one leaves the drive', async () => {
      const sharingContext = setupOwnedDrive([driveRoot.path])
      const privateFile = { ...mockFiles[0], path: '/test1.txt' }
      const ownedFile = { ...mockFiles[1], path: '/Drive/test2.txt' }
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _folder, _onConfirm, onCancel) => onCancel()
      )

      const results = await cut(
        [privateFile, ownedFile],
        { ...mockTargetFolder, path: '/Target' },
        sharingContext
      )

      expect(mockOptions.showMoveValidationModal).toHaveBeenCalledWith(
        'moveOutside',
        [
          expect.objectContaining({
            _id: ownedFile._id,
            driveId: 'drive-sharing'
          })
        ],
        expect.anything(),
        expect.any(Function),
        expect.any(Function)
      )
      expect(results.map(result => result.success)).toEqual([false, false])
      expect(move).not.toHaveBeenCalled()
      expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
    })

    it('asks about both owned drives even if the outer shared path matches first', async () => {
      const sharingContext = setupOwnedDrive(['/Drive', '/Drive/Nested'])
      const files = [
        { ...mockFiles[0], path: '/Drive/test1.txt' },
        { ...mockFiles[1], path: '/Drive/Nested/test2.txt' }
      ]
      const drives = []
      mockOptions.showMoveValidationModal = (
        _type,
        [file],
        _folder,
        confirm,
        cancel
      ) => {
        drives.push(file.driveId)
        if (drives.length === 1) confirm()
        else cancel()
      }

      const results = await cut(files, mockTargetFolder, sharingContext)

      expect(drives).toEqual(['drive-sharing', 'nested-sharing'])
      expect(results.map(result => result.success)).toEqual([false, false])
      expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
    })

    it.each([
      [
        [true, true],
        [true, true, true]
      ],
      [
        [true, false],
        [false, false, false]
      ]
    ])(
      'asks once per share before moving files of two shares, answering %j',
      async (answers, moved) => {
        const sharingContext = {
          ...setupOwnedDrive(['/Bills', '/Team']),
          getSharingForSelf: () => null
        }
        const files = [
          { ...mockFiles[0], path: '/Bills/test1.txt' },
          { ...mockFiles[1], path: '/Bills/test2.txt' },
          { ...mockFiles[1], _id: 'file3', path: '/Team/test3.txt' }
        ]
        const pendingAnswers = [...answers]
        mockOptions.showMoveValidationModal = jest.fn(
          (_type, _file, _folder, onConfirm, onCancel) =>
            pendingAnswers.shift() ? onConfirm() : onCancel()
        )

        const results = await cut(
          files,
          { ...mockTargetFolder, path: '/Target' },
          sharingContext
        )

        expect(
          mockOptions.showMoveValidationModal.mock.calls.map(
            ([type, entries]) => [type, entries.map(file => file._id)]
          )
        ).toEqual([
          ['moveOutside', ['file1', 'file2']],
          ['moveOutside', ['file3']]
        ])
        expect(results.map(result => result.success)).toEqual(moved)
        expect(move).toHaveBeenCalledTimes(moved.filter(Boolean).length)
      }
    )

    it('lists all directly shared items in one confirmation for the destination', async () => {
      const sharingContext = setupOwnedDrive(['/Team'])
      const files = [
        { ...mockFiles[0], path: '/Bills/test1.txt' },
        { ...mockFiles[1], path: '/Notes/test2.txt' }
      ]
      hasOneOfEntriesShared.mockReturnValue(true)
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _files, _folder, confirm) => confirm()
      )

      await cut(files, { ...mockTargetFolder, path: '/Team' }, sharingContext)

      expect(mockOptions.showMoveValidationModal).toHaveBeenCalledTimes(1)
      expect(mockOptions.showMoveValidationModal).toHaveBeenCalledWith(
        'moveSharedInside',
        files,
        expect.objectContaining({ path: '/Team' }),
        expect.any(Function),
        expect.any(Function)
      )
      expect(move).toHaveBeenCalledTimes(2)
    })

    it.each(['received', 'owned'])(
      'leaves a name conflict to the stack when pasting from a %s drive',
      async origin => {
        const sharingContext = setupOwnedDrive([driveRoot.path])
        const file = {
          ...mockFiles[0],
          ...(origin === 'received' && {
            driveId: 'received-drive',
            cozyMetadata: { createdOn: 'https://bob.example' }
          }),
          path: '/Drive/test1.txt',
          _rev: '1-a',
          needsRename: true,
          uniqueName: 'test1 (1).txt'
        }
        mockOptions.showMoveValidationModal = jest.fn(
          (_type, _file, _folder, confirm) => confirm()
        )

        const [result] = await cut([file], mockTargetFolder, sharingContext)

        expect(mockOptions.showMoveValidationModal).toHaveBeenCalledTimes(1)
        expect(mockClient.collection).not.toHaveBeenCalled()
        expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
          mockClient,
          expect.objectContaining({
            file_id: file._id,
            sharing_id: file.driveId ?? 'drive-sharing'
          }),
          expect.objectContaining({ dir_id: mockTargetFolder._id }),
          false
        )
        expect(result.success).toBe(true)
      }
    )

    it('renames a confirmed file whose name is taken in the target', async () => {
      const sharingContext = {
        ...setupOwnedDrive(['/Bills']),
        getSharingForSelf: () => null
      }
      const file = {
        ...mockFiles[0],
        _rev: '1-a',
        name: 'report.txt',
        path: '/Bills/report.txt',
        needsRename: true,
        uniqueName: 'report (1).txt'
      }
      const update = jest.fn().mockResolvedValue({})
      mockClient.collection = jest.fn(() => ({ update }))
      mockOptions.showMoveValidationModal = jest.fn(
        (_type, _file, _folder, onConfirm) => onConfirm()
      )

      await cut(
        [file],
        { ...mockTargetFolder, path: '/Target' },
        sharingContext
      )

      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'report (1).txt' })
      )
      expect(move).toHaveBeenCalledWith(mockClient, file, expect.anything(), {
        force: false
      })
    })

    it.each([
      ['/Drive/Inbox', false],
      ['/Drive-Other/Inbox', true]
    ])(
      'checks the boundary of a plain share when moving to %s',
      async (targetPath, asks) => {
        const sharingContext = {
          ...setupOwnedDrive([driveRoot.path]),
          getSharingForSelf: () => null
        }
        const sharedFile = { ...mockFiles[0], path: '/Drive/test1.txt' }
        mockOptions.showMoveValidationModal = jest.fn(
          (_type, _file, _folder, _onConfirm, onCancel) => onCancel()
        )

        await cut(
          [sharedFile],
          { ...mockTargetFolder, path: targetPath },
          sharingContext
        )

        expect(mockOptions.showMoveValidationModal).toHaveBeenCalledTimes(
          asks ? 1 : 0
        )
        expect(move).toHaveBeenCalledTimes(asks ? 0 : 1)
      }
    )

    it('recognizes the drive around a plain share nested in it', async () => {
      const sharingContext = setupOwnedDrive([
        plainShareRoot.path,
        driveRoot.path
      ])
      const nestedFile = { ...mockFiles[0], path: '/Drive/Plain/test1.txt' }

      await cut([nestedFile], mockTargetFolder, sharingContext)

      expect(move).not.toHaveBeenCalled()
      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        expect.objectContaining({ sharing_id: 'drive-sharing' }),
        expect.objectContaining({ dir_id: 'target-folder' }),
        false
      )
    })

    it('moves inside the drive through the drive route, which never replaces a file', async () => {
      const sharingContext = setupOwnedDrive([driveRoot.path])
      const ownedFile = { ...mockFiles[0], path: '/Drive/Subfolder/test1.txt' }

      await cut([ownedFile], { ...driveRoot, name: 'Drive' }, sharingContext)

      expect(move).not.toHaveBeenCalled()
      expect(moveRelateToSharedDrive).toHaveBeenCalledWith(
        mockClient,
        expect.objectContaining({ sharing_id: 'drive-sharing' }),
        expect.objectContaining({
          sharing_id: 'drive-sharing',
          dir_id: 'drive-root'
        }),
        false
      )
    })

    it.each([
      [
        'out of the drive to a Nextcloud folder',
        { path: '/Drive/test1.txt' },
        { _type: 'io.cozy.remote.nextcloud.files', path: '/Remote' }
      ],
      [
        'to a Nextcloud folder at a path inside the drive',
        { path: '/test1.txt' },
        { _type: 'io.cozy.remote.nextcloud.files', path: '/Drive/Remote' }
      ],
      [
        'from Nextcloud, at a path inside the drive',
        {
          _type: 'io.cozy.remote.nextcloud.files',
          path: '/Drive/test1.txt'
        },
        { path: '/Target' }
      ]
    ])('leaves a move %s to Nextcloud', async (_, fileProps, folderProps) => {
      const findOwnedDrive = makeOwnedDriveLookup(
        mockClient,
        setupOwnedDrive([driveRoot.path])
      )
      const file = { ...mockFiles[0], ...fileProps }
      const folder = { _id: 'folder', name: 'Folder', ...folderProps }

      await executeMove(mockClient, file, folder, { findOwnedDrive })

      expect(moveRelateToSharedDrive).not.toHaveBeenCalled()
      expect(move).toHaveBeenCalledWith(mockClient, file, folder, {
        force: false
      })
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
        mockTargetFolder,
        mockOptions
      )

      expect(copy).toHaveBeenCalledTimes(1)
      expect(result).toHaveLength(1)
      expect(result.every(r => r.success)).toBe(true)
    })
  })
})

describe('makeOwnedDriveLookup', () => {
  it('fetches a shared root again after a failed fetch', async () => {
    const client = {
      getStackClient: () => ({ uri: 'https://alice.example' }),
      fetchQueryAndGetFromState: jest
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ data: [{ _id: 'drive-root', path: '/Drive' }] })
    }
    const findOwnedDrive = makeOwnedDriveLookup(client, {
      sharedPaths: ['/Drive'],
      getSharingForSelf: id =>
        id === 'drive-root'
          ? { id: 'drive-sharing', attributes: { drive: true, owner: true } }
          : null
    })
    const file = { _id: 'file', path: '/Drive/file.txt' }

    await expect(findOwnedDrive(file, file.path)).rejects.toThrow('offline')
    await expect(findOwnedDrive(file, file.path)).resolves.toMatchObject({
      driveId: 'drive-sharing'
    })
  })

  it.each([
    ['a Nextcloud item', { _type: 'io.cozy.remote.nextcloud.files' }],
    ['an item of a drive already known', { driveId: 'known' }]
  ])('leaves %s as it is', async (_, props) => {
    const findOwnedDrive = makeOwnedDriveLookup(
      {},
      {
        sharedPaths: ['/Drive'],
        getSharingForSelf: () => ({
          id: 'drive-sharing',
          attributes: { drive: true, owner: true }
        })
      }
    )
    const item = { _id: 'item', path: '/Drive/item', ...props }

    await expect(findOwnedDrive(item, item.path)).resolves.toBe(item)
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
