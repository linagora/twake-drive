import pick from 'lodash/pick'

import { models } from 'cozy-client'
import flag from 'cozy-flags'

import { indexFiles, makeNormalizedFile, TYPE_DIRECTORY } from './helpers'

import { ROOT_DIR_ID, TRASH_DIR_ID } from '@/constants/config'

models.file.shouldBeOpenedByOnlyOffice = jest.fn(() => false)

const noteFileProps = {
  name: 'note.cozy-note',
  metadata: {
    content: '',
    schema: '',
    title: '',
    version: ''
  }
}

describe('indexFiles', () => {
  afterEach(() => {
    flag.mockReturnValue(false)
  })

  it('indexes live trash-like names but excludes Bin files and folders', async () => {
    const files = [
      { _id: ROOT_DIR_ID, type: TYPE_DIRECTORY, path: '/' },
      {
        _id: TRASH_DIR_ID,
        dir_id: ROOT_DIR_ID,
        type: TYPE_DIRECTORY,
        name: '.cozy_trash',
        path: '/.cozy_trash'
      },
      {
        _id: 'live',
        dir_id: ROOT_DIR_ID,
        type: TYPE_DIRECTORY,
        name: '.cozy_trash_backup',
        path: '/.cozy_trash_backup'
      },
      {
        _id: 'trashed-folder',
        dir_id: TRASH_DIR_ID,
        type: TYPE_DIRECTORY,
        name: 'Projects',
        path: '/.cozy_trash/Projects'
      },
      {
        _id: 'trashed-file',
        dir_id: TRASH_DIR_ID,
        type: 'file',
        name: 'report.txt',
        trashed: true
      }
    ]
    const fetchJSON = jest.fn().mockResolvedValue({
      rows: files.map(file => ({ id: file._id, doc: file }))
    })

    const search = await indexFiles({ getStackClient: () => ({ fetchJSON }) })

    expect(search.search('cozy_trash')).toEqual([
      expect.objectContaining({ id: 'live' })
    ])
    expect(search.search('Projects')).toEqual([])
    expect(search.search('report')).toEqual([])
  })

  it.each([
    [false, '/nextcloud/account1'],
    [true, '/external/nextcloud-shortcut']
  ])(
    'routes Nextcloud search results with the integration hidden: %s',
    async (isNextcloudHidden, expectedUrl) => {
      flag.mockImplementation(
        name => name === 'drive.hide-nextcloud-dev' && isNextcloudHidden
      )
      const files = [
        { _id: ROOT_DIR_ID, type: TYPE_DIRECTORY, path: '/' },
        {
          _id: 'nextcloud-shortcut',
          dir_id: ROOT_DIR_ID,
          type: 'file',
          class: 'shortcut',
          name: 'Nextcloud.url',
          cozyMetadata: {
            createdByApp: 'nextcloud',
            sourceAccount: 'account1'
          }
        }
      ]
      const fetchJSON = jest.fn(async (_method, path) => {
        const fields = new URL(path, 'https://cozy.test').searchParams
          .get('Fields')
          .split(',')
        return {
          rows: files.map(file => ({ id: file._id, doc: pick(file, fields) }))
        }
      })

      const search = await indexFiles({ getStackClient: () => ({ fetchJSON }) })

      expect(search.search('Nextcloud')).toEqual([
        expect.objectContaining({
          id: 'nextcloud-shortcut',
          url: expectedUrl,
          openOn: 'drive'
        })
      ])
    }
  )
})

describe('makeNormalizedFile', () => {
  beforeEach(() => {
    models.file.shouldBeOpenedByOnlyOffice = jest.fn(() => false)
  })

  it('should return correct values for a directory', () => {
    const folders = []
    const file = {
      _id: 'fileId',
      type: TYPE_DIRECTORY,
      path: 'filePath',
      name: 'fileName'
    }

    const normalizedFile = makeNormalizedFile(folders, file)

    expect(normalizedFile).toEqual({
      id: 'fileId',
      name: 'fileName',
      path: 'filePath',
      url: '/folder/fileId',
      parentUrl: '/folder/fileId',
      openOn: 'drive',
      mime: undefined,
      type: 'directory'
    })
  })

  it('should return correct values for a file', () => {
    const folders = [{ _id: 'folderId', path: 'folderPath' }]
    const file = {
      _id: 'fileId',
      dir_id: 'folderId',
      type: 'file',
      name: 'fileName'
    }

    const normalizedFile = makeNormalizedFile(folders, file)

    expect(normalizedFile).toEqual({
      id: 'fileId',
      name: 'fileName',
      path: 'folderPath',
      url: '/folder/folderId/file/fileId',
      parentUrl: '/folder/folderId',
      openOn: 'drive',
      mime: undefined,
      type: 'file'
    })
  })

  it('should return correct values for a note', () => {
    const folders = [{ _id: 'folderId', path: 'folderPath' }]
    const file = {
      _id: 'fileId',
      id: 'noteId',
      dir_id: 'folderId',
      type: 'file',
      name: 'fileName',
      ...noteFileProps
    }

    const normalizedFile = makeNormalizedFile(folders, file)

    expect(normalizedFile).toEqual({
      id: 'fileId',
      name: 'note.cozy-note',
      path: 'folderPath',
      url: '/n/noteId',
      parentUrl: '/folder/folderId',
      openOn: 'notes',
      mime: undefined,
      type: 'file'
    })
  })

  it('should treat a note without metadata as a file', () => {
    const folders = [{ _id: 'folderId', path: 'folderPath' }]
    const file = {
      _id: 'fileId',
      id: 'noteId',
      dir_id: 'folderId',
      type: 'file',
      name: 'note.cozy-note'
    }

    const normalizedFile = makeNormalizedFile(folders, file)

    expect(normalizedFile).toEqual({
      id: 'fileId',
      name: 'note.cozy-note',
      path: 'folderPath',
      url: '/folder/folderId/file/fileId',
      parentUrl: '/folder/folderId',
      openOn: 'drive',
      mime: undefined,
      type: 'file'
    })
  })

  it('should include driveId when file is OnlyOffice document', () => {
    models.file.shouldBeOpenedByOnlyOffice = jest.fn(() => true)
    const folders = [{ _id: 'folderId', path: 'folderPath' }]
    const file = {
      _id: 'fileId',
      id: 'onlyofficeId',
      dir_id: 'folderId',
      type: 'file',
      name: 'document.docx',
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      class: 'document',
      driveId: 'drive123'
    }

    const normalizedFile = makeNormalizedFile(folders, file)

    expect(normalizedFile.url).toContain('/onlyoffice/drive123/')
  })

  it('opens PDF results in the personal or shared drive viewer', () => {
    const file = {
      _id: 'pdfId',
      dir_id: 'folderId',
      type: 'file',
      name: 'contract.pdf',
      class: 'pdf'
    }
    expect(makeNormalizedFile([], file).url).toBe('/folder/folderId/file/pdfId')
    expect(makeNormalizedFile([], { ...file, driveId: 'drive123' }).url).toBe(
      '/shareddrive/drive123/folderId/file/pdfId'
    )
  })

  it('preserves the drive id when opening a shortcut from search', () => {
    const file = {
      _id: 'remote-shortcut',
      type: 'file',
      class: 'shortcut',
      driveId: 'sharing-1',
      name: 'External link.url'
    }

    expect(makeNormalizedFile([], file).url).toBe(
      '/external/sharing-1/remote-shortcut'
    )
  })

  it('opens legacy folder contents according to their type', () => {
    models.file.shouldBeOpenedByOnlyOffice.mockReturnValue(false)
    const dirId = 'io.cozy.files.shared-drives-dir'
    const folders = [{ _id: dirId, path: '/Recovered files' }]
    const file = {
      _id: 'kept-file',
      dir_id: dirId,
      type: 'file',
      name: 'kept.txt'
    }
    expect(makeNormalizedFile(folders, file).url).toBe(
      `/folder/${dirId}/file/kept-file`
    )
    expect(
      makeNormalizedFile(folders, {
        ...file,
        class: 'shortcut'
      }).url
    ).toBe('/external/kept-file')
  })
})
