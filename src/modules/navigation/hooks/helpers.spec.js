import flag from 'cozy-flags'

import { computeFileType, computeApp, computePath } from './helpers'

import { TRASH_DIR_ID, SHARED_DRIVES_DIR_ID } from '@/constants/config'
import { DRIVE_ROOT_TYPE } from '@/modules/shareddrives/types'
import {
  makeExcalidrawFileRoute,
  isExcalidrawEnabled
} from '@/modules/views/Excalidraw/helpers'
import {
  makeOnlyOfficeFileRoute,
  isOfficeEnabled
} from '@/modules/views/OnlyOffice/helpers'

jest.mock('modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('modules/views/OnlyOffice/helpers'),
  makeOnlyOfficeFileRoute: jest.fn(),
  isOfficeEnabled: jest.fn()
}))
jest.mock('modules/views/Excalidraw/helpers', () => ({
  ...jest.requireActual('modules/views/Excalidraw/helpers'),
  makeExcalidrawFileRoute: jest.fn(),
  isExcalidrawEnabled: jest.fn()
}))
jest.mock('cozy-flags', () => jest.fn())

describe('computeFileType', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    isOfficeEnabled.mockReturnValue(false)
    isExcalidrawEnabled.mockReturnValue(false)
  })

  it('should return "trash" for the trash directory', () => {
    const file = { _id: TRASH_DIR_ID }
    expect(computeFileType(file)).toBe('trash')
  })

  it('should return "nextcloud-trash" for Nextcloud trash directory', () => {
    const file = { _id: 'io.cozy.remote.nextcloud.files.trash-dir' }
    expect(computeFileType(file)).toBe('nextcloud-trash')
  })

  it('opens ordinary files in the legacy drives directory as files', () => {
    const file = {
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file'
    }
    expect(computeFileType(file)).toBe('file')
  })

  it.each(['file', 'directory'])(
    'opens a legacy %s through its ordinary route',
    type => {
      const file = {
        _id: 'kept-item',
        _type: 'io.cozy.files',
        type,
        dir_id: SHARED_DRIVES_DIR_ID
      }
      expect(
        computePath(file, {
          type: computeFileType(file),
          pathname: `/folder/${SHARED_DRIVES_DIR_ID}`,
          isPublic: false,
          client: null
        })
      ).toBe(type === 'file' ? 'file/kept-item' : '../kept-item')
    }
  )

  it('resolves local invitation shortcuts before opening their remote file', () => {
    const file = {
      _id: 'local-shortcut',
      _type: 'io.cozy.files',
      type: 'file',
      class: 'shortcut',
      metadata: {
        target: {
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          mime: 'image/png'
        }
      }
    }
    const type = computeFileType(file)
    expect(type).toBe('shortcut')
    expect(
      computePath(file, {
        type,
        pathname: '/folder/io.cozy.files.root-dir',
        isPublic: false,
        client: null
      })
    ).toBe('/external/local-shortcut')
  })

  it('should return "shared-drive-root-file" for file-root shared drives', () => {
    const file = {
      dir_id: '',
      _type: 'io.cozy.files',
      type: 'file',
      driveId: 'drive456',
      drive_root_type: DRIVE_ROOT_TYPE.FILE
    }
    expect(computeFileType(file)).toBe('shared-drive-root-file')
  })

  it('routes federated folders using their sharing metadata', () => {
    const file = {
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'directory',
      driveId: 'drive456',
      drive_root_type: DRIVE_ROOT_TYPE.DIRECTORY
    }
    expect(computeFileType(file)).toBe('shared-drive')
  })

  it('should return "onlyoffice" for file-root shared drives opened by OnlyOffice when Office is enabled', () => {
    const file = {
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      class: 'text',
      name: 'CIR.docx',
      driveId: 'drive456',
      drive_root_type: DRIVE_ROOT_TYPE.FILE
    }
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
  })

  it('should return "onlyoffice" for file-root shared drive .url shortcuts on the recipient when Office is enabled', () => {
    // The recipient sees the file-root sharing as a `.url` shortcut
    // (class: 'shortcut', mime: application/internet-shortcut). The stack
    // exposes the shared file's real class in metadata.target.class so we
    // can route to OnlyOffice without re-deriving the class.
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'CIR.docx',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'text',
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      }
    }
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
  })

  it('should return "onlyoffice" for spreadsheet file-root shared drive .url shortcuts on the recipient', () => {
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'Budget.xlsx',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'spreadsheet',
          mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }
      }
    }
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
  })

  it('should return "excalidraw" for Excalidraw file-root shared drive .url shortcuts on the recipient', () => {
    // The recipient sees the shared Excalidraw drawing as a `.url` shortcut,
    // so its own name ends in `.url`; the real document is exposed in
    // metadata.target. With Excalidraw enabled it must open in its editor
    // rather than the generic shared-drive root-file viewer.
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'Diagram.url',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'text',
          mime: 'application/vnd.excalidraw+json'
        }
      }
    }
    isExcalidrawEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('excalidraw')
  })

  it('should return "shared-drive-root-file" for Excalidraw file-root .url shortcuts when Excalidraw is disabled', () => {
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'Diagram.url',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'graphics',
          mime: 'application/vnd.excalidraw+json'
        }
      }
    }
    expect(computeFileType(file)).toBe('shared-drive-root-file')
  })

  it('should return "shared-drive-root-file" for file-root .url shortcuts when Office is disabled', () => {
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'CIR.docx',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'text',
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      }
    }
    expect(computeFileType(file)).toBe('shared-drive-root-file')
  })

  it.each([
    ['Contact.vcf', 'text/vcard'],
    ['Event.ics', 'text/calendar'],
    ['Notes.txt', 'text/plain']
  ])(
    'should return "shared-drive-root-file" for a %s file-root .url shortcut OnlyOffice cannot open',
    (name, mime) => {
      // The stack derives class 'text' from any text/* mime
      const file = {
        driveId: 'sharing-1',
        _id: 'shortcut-1',
        name,
        mime: 'application/internet-shortcut',
        class: 'shortcut',
        dir_id: SHARED_DRIVES_DIR_ID,
        _type: 'io.cozy.files',
        type: 'file',
        metadata: {
          target: {
            _type: 'io.cozy.files',
            drive_root_type: DRIVE_ROOT_TYPE.FILE,
            class: 'text',
            mime
          }
        }
      }
      isOfficeEnabled.mockReturnValue(true)
      expect(computeFileType(file)).toBe('shared-drive-root-file')
    }
  )

  describe('note shared alone as a shared drive, on the recipient', () => {
    // Shapes built by useTransformFolderListHasSharedDriveShortcuts: the name
    // and mime come from the sharing rule, so they carry no note metadata.
    const noteRootRow = {
      _id: 'note-1',
      id: 'note-1',
      _type: 'io.cozy.files',
      type: 'file',
      name: 'Meeting.cozy-note',
      mime: 'text/vnd.cozy.note+markdown',
      dir_id: '',
      driveId: 'sharing-1',
      drive_root_type: DRIVE_ROOT_TYPE.FILE
    }

    it('keeps the note out of OnlyOffice when its .url shortcut is merged in', () => {
      const file = {
        ...noteRootRow,
        class: 'shortcut',
        metadata: {
          target: {
            _type: 'io.cozy.files',
            drive_root_type: DRIVE_ROOT_TYPE.FILE,
            class: 'text',
            mime: 'text/vnd.cozy.note+markdown'
          }
        }
      }

      expect(computeFileType(file, { isOfficeEnabled: true })).toBe(
        'shared-drive-root-file'
      )
    })

    it('keeps the note out of OnlyOffice when no shortcut is merged in', () => {
      expect(computeFileType(noteRootRow, { isOfficeEnabled: true })).toBe(
        'shared-drive-root-file'
      )
    })
  })

  it.each(['notes.txt', 'notes.md'])(
    'should return "shared-drive-root-file" for a file-root .url shortcut named %s, even to an Office document',
    name => {
      const file = {
        driveId: 'sharing-1',
        _id: 'shortcut-1',
        name,
        mime: 'application/internet-shortcut',
        class: 'shortcut',
        dir_id: SHARED_DRIVES_DIR_ID,
        _type: 'io.cozy.files',
        type: 'file',
        metadata: {
          target: {
            _type: 'io.cozy.files',
            drive_root_type: DRIVE_ROOT_TYPE.FILE,
            class: 'text',
            mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          }
        }
      }
      isOfficeEnabled.mockReturnValue(true)
      expect(computeFileType(file)).toBe('shared-drive-root-file')
    }
  )

  it('should return "shortcut" for legacy file-root .url shortcuts without metadata.target.mime', () => {
    const file = {
      _id: 'shortcut-1',
      name: 'CIR.docx',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE
        }
      }
    }
    expect(computeFileType(file)).toBe('shortcut')
  })

  it('opens directory-root shortcuts through the shortcut route', () => {
    const file = {
      _id: 'shortcut-1',
      name: 'My Drive',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.DIRECTORY
        }
      }
    }
    expect(computeFileType(file)).toBe('shortcut')
  })

  it('should return "nextcloud-directory" for Nextcloud directories', () => {
    const file = { _type: 'io.cozy.remote.nextcloud.files', type: 'directory' }
    expect(computeFileType(file)).toBe('nextcloud-directory')
  })

  it('should return "nextcloud-file" for Nextcloud files', () => {
    const file = { _type: 'io.cozy.remote.nextcloud.files', type: 'file' }
    expect(computeFileType(file)).toBe('nextcloud-file')
  })

  it('should return "public-note-same-instance" for public notes on the same instance', () => {
    const file = {
      _type: 'io.cozy.files',
      name: 'My journal.cozy-note',
      type: 'file',
      metadata: {
        title: '',
        version: '0'
      },
      cozyMetadata: {
        createdOn: 'https://example.com/'
      }
    }
    expect(
      computeFileType(file, { isPublic: true, cozyUrl: 'https://example.com' })
    ).toBe('public-note-same-instance')
  })

  it('should return "note" for notes on the same instance', () => {
    const file = {
      _type: 'io.cozy.files',
      name: 'My journal.cozy-note',
      type: 'file',
      metadata: {
        title: '',
        version: '0'
      },
      cozyMetadata: {
        createdOn: 'https://example.com/'
      }
    }
    expect(computeFileType(file, { cozyUrl: 'https://example.com/' })).toBe(
      'note'
    )
  })

  it('should return "public-note" for notes on an another instance', () => {
    const file = {
      _type: 'io.cozy.files',
      name: 'My journal.cozy-note',
      type: 'file',
      metadata: {
        title: '',
        version: '0'
      },
      cozyMetadata: {
        createdOn: 'https://example.com/'
      }
    }
    expect(computeFileType(file, { cozyUrl: 'https://another.com/' })).toBe(
      'public-note'
    )
  })

  it('should return "public-note" for public notes', () => {
    const file = {
      _type: 'io.cozy.files',
      name: 'My journal.cozy-note',
      type: 'file',
      metadata: {
        title: '',
        version: '0'
      },
      cozyMetadata: {
        createdOn: 'https://example.com/'
      }
    }
    expect(
      computeFileType(file, { isPublic: true, cozyUrl: 'https://another.com' })
    ).toBe('public-note')
  })

  it('should return "onlyoffice" for files opened by OnlyOffice when Office is enabled', () => {
    const file = {
      _type: 'io.cozy.files',
      class: 'text',
      name: 'My document.docx',
      type: 'file'
    }
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
  })

  it('should return "onlyoffice" for PDFs when Office and PDF editing flag are enabled', () => {
    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    const file = {
      _id: 'pdf-1',
      _type: 'io.cozy.files',
      class: 'pdf',
      mime: 'application/pdf',
      name: 'contract.pdf',
      type: 'file'
    }

    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
  })

  it('should keep PDFs in the file viewer when PDF editing flag is disabled', () => {
    flag.mockReturnValue(false)
    const file = {
      _id: 'pdf-1',
      _type: 'io.cozy.files',
      class: 'pdf',
      mime: 'application/pdf',
      name: 'contract.pdf',
      type: 'file'
    }

    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('file')
    isOfficeEnabled.mockReturnValue(false)
    expect(computeFileType(file)).toBe('file')
  })

  it('should route a shared-drive PDF through OnlyOffice when enabled', () => {
    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    const file = {
      _id: 'pdf-1',
      _type: 'io.cozy.files',
      class: 'pdf',
      mime: 'application/pdf',
      name: 'contract.pdf',
      type: 'file',
      dir_id: 'shared-folder',
      driveId: 'drive-1'
    }

    isOfficeEnabled.mockReturnValue(true)
    const type = computeFileType(file)
    makeOnlyOfficeFileRoute.mockReturnValue('/onlyoffice/drive-1/pdf-1')

    expect(type).toBe('onlyoffice')
    expect(
      computePath(file, {
        type,
        pathname: '/shareddrive/drive-1/shared-folder',
        isPublic: false
      })
    ).toBe('/onlyoffice/drive-1/pdf-1')
  })

  it('should route a file-root shared-drive PDF shortcut through OnlyOffice only when Office and PDF editing flag are enabled', () => {
    const file = {
      driveId: 'sharing-1',
      _id: 'shortcut-1',
      name: 'contract.pdf',
      mime: 'application/internet-shortcut',
      class: 'shortcut',
      dir_id: SHARED_DRIVES_DIR_ID,
      _type: 'io.cozy.files',
      type: 'file',
      metadata: {
        target: {
          _type: 'io.cozy.files',
          drive_root_type: DRIVE_ROOT_TYPE.FILE,
          class: 'pdf',
          mime: 'application/pdf'
        }
      }
    }

    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('onlyoffice')
    isOfficeEnabled.mockReturnValue(false)
    expect(computeFileType(file)).toBe('shared-drive-root-file')

    flag.mockReturnValue(false)
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('shared-drive-root-file')
  })

  it.each([
    {
      desc: 'should return "excalidraw" for .excalidraw files when Excalidraw is enabled',
      isExcalidrawEnabled: true,
      expected: 'excalidraw'
    },
    {
      desc: 'should return "file" for .excalidraw files when Excalidraw is disabled',
      isExcalidrawEnabled: false,
      expected: 'file'
    }
  ])('$desc', ({ isExcalidrawEnabled: enabled, expected }) => {
    isExcalidrawEnabled.mockReturnValue(enabled)
    const file = {
      _type: 'io.cozy.files',
      name: 'My drawing.excalidraw',
      type: 'file'
    }
    expect(computeFileType(file)).toBe(expected)
  })

  it('should prefer "excalidraw" over "onlyoffice" for a text-class .excalidraw file', () => {
    const file = {
      _type: 'io.cozy.files',
      class: 'text',
      name: 'My drawing.excalidraw',
      type: 'file'
    }
    isExcalidrawEnabled.mockReturnValue(true)
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('excalidraw')
  })

  it('should return "file" for files opened by OnlyOffice when Office is disabled', () => {
    const file = {
      _type: 'io.cozy.files',
      class: 'text',
      name: 'My document.docx',
      type: 'file'
    }
    expect(computeFileType(file)).toBe('file')
  })

  it('should return "file" for files that OnlyOffice can\'t open (.txt, .md)', () => {
    const file = {
      _type: 'io.cozy.files',
      class: 'text',
      name: 'My markdown.md',
      type: 'file'
    }
    isOfficeEnabled.mockReturnValue(true)
    expect(computeFileType(file)).toBe('file')
  })

  it('should return "nextcloud" for Nextcloud shortcuts', () => {
    const file = {
      _type: 'io.cozy.files',
      class: 'shortcut',
      cozyMetadata: {
        createdByApp: 'nextcloud'
      }
    }
    expect(computeFileType(file)).toBe('nextcloud')
  })

  it('should return "shortcut" for other shortcuts', () => {
    const file = { _type: 'io.cozy.files', class: 'shortcut' }
    expect(computeFileType(file)).toBe('shortcut')
  })

  it('should return "directory" for directories', () => {
    const file = { _type: 'io.cozy.files', type: 'directory' }
    expect(computeFileType(file)).toBe('directory')
  })

  it('should return "shared-drive-file" for a recipient shared-drive file nested in a folder', () => {
    // A file a recipient sees inside a shared drive (e.g. from Recents or
    // Search, fed by the dataproxy) carries a `driveId` but lives in a regular
    // folder, so its `dir_id` is its real parent, not SHARED_DRIVES_DIR_ID. It
    // must still route through the proxied /shareddrive viewer, otherwise it
    // opens via the local /files/:id route which 404s (the file only exists on
    // the owner's instance).
    const file = {
      dir_id: 'regular-folder',
      _type: 'io.cozy.files',
      type: 'file',
      driveId: 'drive789'
    }
    expect(computeFileType(file)).toBe('shared-drive-file')
  })

  it('should return "file" for a driveId file missing dir_id (avoids a computePath throw)', () => {
    // Without dir_id the /shareddrive route can't be built; degrade to the
    // local file route instead of classifying it shared-drive-file and letting
    // computePath throw during render.
    const file = {
      _id: 'file123',
      _type: 'io.cozy.files',
      type: 'file',
      driveId: 'drive789'
    }
    expect(computeFileType(file)).toBe('file')
  })

  it('should return "file" for shared-drive root files (file-root sharings) owned by the user', () => {
    // When the user is the owner of a federated sharing whose root is a
    // file, the file lives on the user's instance in a regular folder
    // (typically `io.cozy.files.root-dir`), not in the shared-drives
    // directory. It should therefore be opened as a normal file, not
    // routed through the active Sharings tab.
    const file = {
      _id: '3d8083154feb44bb1abef401040173d5',
      _type: 'io.cozy.files',
      type: 'file',
      mime: 'text/markdown',
      class: 'text',
      name: 'test.md',
      dir_id: 'io.cozy.files.root-dir',
      driveId: '3d8083154feb44bb1abef40104018386',
      drive_root_type: DRIVE_ROOT_TYPE.FILE
    }
    expect(computeFileType(file)).toBe('file')
  })

  it('opens synthetic file roots without requiring a local parent folder', () => {
    const file = {
      _type: 'io.cozy.files',
      type: 'file',
      dir_id: '',
      driveId: '3d8083154feb44bb1abef40104018386',
      drive_root_type: DRIVE_ROOT_TYPE.FILE
    }
    expect(computeFileType(file)).toBe('shared-drive-root-file')
  })
})

describe('computeApp', () => {
  it('should return "nextcloud" for "nextcloud-file" type', () => {
    expect(computeApp('nextcloud-file')).toBe('nextcloud')
  })

  it('should return "notes" for "note" type', () => {
    expect(computeApp('note')).toBe('notes')
  })

  it('should return the bridge app for bridge document types', () => {
    expect(computeApp('docs')).toBe('docs')
    expect(computeApp('grist')).toBe('grist')
  })

  it('should return "drive" for in-app editor types', () => {
    expect(computeApp('excalidraw')).toBe('drive')
    expect(computeApp('onlyoffice')).toBe('drive')
    expect(computeApp('pdf')).toBe('drive')
  })

  it('should return "drive" for any other types', () => {
    expect(computeApp('unknown-type')).toBe('drive')
    expect(computeApp('file')).toBe('drive')
  })
})

describe('computePath', () => {
  it('should return correct path for trash', () => {
    expect(computePath({}, { type: 'trash', pathname: '/any/path' })).toBe(
      '/trash'
    )
  })

  it('should return correct path for nextcloud-trash', () => {
    expect(
      computePath({}, { type: 'nextcloud-trash', pathname: '/some/path' })
    ).toBe('/some/path/trash')
  })

  it('should return correct path for nextcloud', () => {
    const file = { cozyMetadata: { sourceAccount: 'account1' } }
    expect(computePath(file, { type: 'nextcloud', pathname: '/any' })).toBe(
      '/nextcloud/account1'
    )
  })

  it('should return correct path for nextcloud-directory', () => {
    const file = { path: '/folder' }
    expect(
      computePath(file, { type: 'nextcloud-directory', pathname: '/some/path' })
    ).toBe('/some/path?path=/folder')
  })

  it('should return correct path for nextcloud-file', () => {
    const file = { links: { self: '/file/link' } }
    expect(
      computePath(file, { type: 'nextcloud-file', pathname: '/any' })
    ).toBe('/file/link')
  })

  it('should return correct path for note', () => {
    const file = { _id: 'note123' }
    expect(computePath(file, { type: 'note', pathname: '/any' })).toBe(
      '/n/note123'
    )
  })

  it('should return the bridge path for docs', () => {
    const file = { _id: 'f1', metadata: { externalId: 'docs-1' } }
    expect(computePath(file, { type: 'docs', pathname: '/any' })).toBe(
      '/bridge/docs/docs-1'
    )
  })

  it('should return the bridge path for grist', () => {
    const file = { _id: 'f1', metadata: { externalId: 'grist-1' } }
    expect(computePath(file, { type: 'grist', pathname: '/any' })).toBe(
      '/bridge/grist/grist-1'
    )
  })

  it('should return correct path for public-note', () => {
    const file = { _id: 'note123' }
    expect(
      computePath(file, { type: 'public-note', pathname: '/public' })
    ).toBe('/note/note123')
  })

  it('should return correct path for public-note with driveId in shared drive', () => {
    const file = { _id: 'note123', driveId: 'drive456' }
    expect(
      computePath(file, { type: 'public-note', pathname: '/public' })
    ).toBe('/note/drive456/note123?returnUrl=')
  })

  it('should return correct path for public-note-same-instance', () => {
    const file = { _id: 'note123' }
    expect(
      computePath(file, {
        type: 'public-note-same-instance',
        pathname: '/public'
      })
    ).toBe('/?id=note123')
  })

  it('should return correct path for shortcut', () => {
    const file = { _id: 'shortcut123' }
    expect(computePath(file, { type: 'shortcut', pathname: '/any' })).toBe(
      '/external/shortcut123'
    )
  })

  it('should return correct path for a shortcut inside a shared drive', () => {
    const file = { _id: 'shortcut123', driveId: 'drive123' }
    expect(computePath(file, { type: 'shortcut', pathname: '/any' })).toBe(
      '/external/drive123/shortcut123'
    )
  })

  it('should return correct path for directory at root', () => {
    const file = { _id: 'dir123' }
    expect(computePath(file, { type: 'directory', pathname: '/root' })).toBe(
      'dir123'
    )
  })

  it('should return correct path for nested directory', () => {
    const file = { _id: 'dir123' }
    expect(
      computePath(file, { type: 'directory', pathname: '/root/nested' })
    ).toBe('../dir123')
  })

  it('should open a directory from recents in the folder view', () => {
    const file = { _id: 'dir123' }
    expect(computePath(file, { type: 'directory', pathname: '/recent' })).toBe(
      '/folder/dir123'
    )
  })

  it('should open a shared drive directory from recents in its drive', () => {
    const file = { _id: 'dir123', driveId: 'drive456' }
    expect(
      computePath(file, { type: 'shared-drive', pathname: '/recent' })
    ).toBe('/shareddrive/drive456/dir123')
  })

  it.each([
    {
      type: 'onlyoffice',
      builder: makeOnlyOfficeFileRoute,
      route: '/onlyoffice/route'
    },
    {
      type: 'excalidraw',
      builder: makeExcalidrawFileRoute,
      route: '/excalidraw/route'
    }
  ])('should return correct path for $type', ({ type, builder, route }) => {
    const file = { _id: 'file123' }
    builder.mockReturnValue(route)
    expect(
      computePath(file, { type, pathname: '/some/path', isPublic: true })
    ).toBe(route)
    expect(builder).toHaveBeenCalledWith('file123', {
      driveId: undefined,
      fromPathname: '/some/path',
      fromPublicFolder: true
    })
  })

  it('should return correct path for shared-drive', () => {
    const file = { _id: 'file123', driveId: 'drive456' }
    expect(computePath(file, { type: 'shared-drive', pathname: '/any' })).toBe(
      '/shareddrive/drive456/file123'
    )
  })

  it('should keep a shared drive in the active sharings tab', () => {
    const file = { _id: 'folder123', driveId: 'drive456' }
    expect(
      computePath(file, {
        type: 'shared-drive',
        pathname: '/sharings/drives'
      })
    ).toBe('/sharings/drives/shareddrive/drive456/folder123')
  })

  it('should return folder path for shared-drive when opened from folder view', () => {
    const file = { _id: 'folder123', driveId: 'drive456' }
    expect(
      computePath(file, {
        type: 'shared-drive',
        pathname: '/folder'
      })
    ).toBe('/folder/folder123')
  })

  it('should stay in the embedded space for shared drive folders and files', () => {
    const pathname = '/embed/sharings/drive456/root'
    expect(
      computePath(
        { _id: 'folder123', driveId: 'drive456' },
        { type: 'shared-drive', pathname }
      )
    ).toBe('/embed/sharings/drive456/folder123')
    expect(
      computePath(
        { _id: 'file123', driveId: 'drive456', dir_id: 'folder123' },
        { type: 'shared-drive-file', pathname }
      )
    ).toBe('/embed/sharings/drive456/folder123/file/file123')
  })

  it('should return correct path for shared-drive-root-file', () => {
    const file = {
      _id: 'file123',
      driveId: 'drive456',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, {
        type: 'shared-drive-root-file',
        pathname: '/any'
      })
    ).toBe('/shareddrive/drive456/file/file123')
  })

  it('should return sharings-scoped path for shared-drive-root-file from sharings', () => {
    const file = {
      _id: 'file123',
      driveId: 'drive456',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, {
        type: 'shared-drive-root-file',
        pathname: '/sharings/drives'
      })
    ).toBe('/sharings/drives/shareddrive/drive456/file/file123')
  })

  it('should return correct for shared-drive in case user is owner', () => {
    const file = { _id: 'file123' }
    expect(computePath(file, { type: 'shared-drive', pathname: '/any' })).toBe(
      '/folder/file123'
    )
  })

  it('should return correct path for shared-drive-file', () => {
    const file = {
      _id: 'file123',
      dir_id: SHARED_DRIVES_DIR_ID,
      driveId: 'drive789',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, { type: 'shared-drive-file', pathname: '/any' })
    ).toBe('/shareddrive/drive789/io.cozy.files.shared-drives-dir/file/file123')
  })

  it('should return a /shareddrive path for a recipient shared-drive file nested in a folder', () => {
    // Recents/Search hand a shared-drive file with its real parent folder as
    // dir_id; the path must scope it to the proxied shared drive.
    flag.mockReturnValue(false)
    const file = {
      _id: 'file123',
      dir_id: 'parent-folder',
      driveId: 'drive789',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, { type: 'shared-drive-file', pathname: '/recent' })
    ).toBe('/shareddrive/drive789/parent-folder/file/file123')
  })

  it('should keep a shared-drive file in the Recent viewer with the personal recents', () => {
    flag.mockImplementation(name => name === 'drive.recents.enabled')
    const file = {
      _id: 'file123',
      dir_id: 'parent-folder',
      driveId: 'drive789',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, { type: 'shared-drive-file', pathname: '/recent' })
    ).toBe('/recent/file/file123')
    expect(
      computePath(file, { type: 'shared-drive-file', pathname: '/any' })
    ).toBe('/shareddrive/drive789/parent-folder/file/file123')
  })

  it('should keep a shared-drive file viewer in the active sharings tab', () => {
    const file = {
      _id: 'file123',
      dir_id: 'parent-folder',
      driveId: 'drive789',
      _type: 'io.cozy.files'
    }
    expect(
      computePath(file, {
        type: 'shared-drive-file',
        pathname: '/sharings/with-me/shareddrive/drive789/parent-folder'
      })
    ).toBe('/sharings/with-me/shareddrive/drive789/parent-folder/file/file123')
  })

  it('should throw error for shared-drive-file without driveId', () => {
    const file = {
      _id: 'file123',
      dir_id: 'dir456',
      _type: 'io.cozy.files'
    }
    expect(() =>
      computePath(file, { type: 'shared-drive-file', pathname: '/any' })
    ).toThrow('Missing driveId or invalid file type in shared drive file')
  })

  it('should throw error for shared-drive-file without dir_id', () => {
    const file = {
      _id: 'file123',
      driveId: 'drive789',
      _type: 'io.cozy.files'
    }
    expect(() =>
      computePath(file, { type: 'shared-drive-file', pathname: '/any' })
    ).toThrow('Missing dir_id in shared drive file')
  })

  it('should return correct path for default case', () => {
    const file = { _id: 'file123' }
    expect(computePath(file, { type: 'unknown', pathname: '/any' })).toBe(
      'file/file123'
    )
  })

  it('should open an owner folder from sharings in the normal Drive view', () => {
    const file = { _id: 'folder-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'directory',
        pathname: '/sharings/by-me',
        isPublic: false,
        client: null,
        isOwner: true
      })
    ).toBe('/folder/folder-1')
  })

  it('should open a nested owner folder from sharings in the normal Drive view', () => {
    const file = { _id: 'folder-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'directory',
        pathname: '/sharings/by-me/folder/parent-folder',
        isPublic: false,
        client: null,
        isOwner: true
      })
    ).toBe('/folder/folder-1')
  })

  it('should open an owner file from sharings in the normal Drive viewer', () => {
    const file = { _id: 'file-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'file',
        pathname: '/sharings/by-me',
        isPublic: false,
        client: null,
        isOwner: true
      })
    ).toBe('/folder/io.cozy.files.root-dir/file/file-1')
  })

  it('should keep the tab route for a recipient directory in sharings', () => {
    const file = { _id: 'folder-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'directory',
        pathname: '/sharings/with-me',
        isPublic: false,
        client: null,
        isOwner: false
      })
    ).toBe('folder/folder-1')
  })

  it('should keep the tab route for a recipient file in sharings', () => {
    const file = { _id: 'file-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'file',
        pathname: '/sharings/with-me',
        isPublic: false,
        client: null,
        isOwner: false
      })
    ).toBe('file/file-1')
  })

  it('should keep nested sharings folders inside the active tab', () => {
    const file = { _id: 'folder-1', dir_id: 'io.cozy.files.root-dir' }
    expect(
      computePath(file, {
        type: 'directory',
        pathname: '/sharings/with-me/folder/parent-folder'
      })
    ).toBe('../folder-1')
  })
})
