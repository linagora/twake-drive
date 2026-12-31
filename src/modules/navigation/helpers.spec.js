import {
  findDownloadsSubfolderId,
  makeDriveNavRegExp,
  makeFoldersNavRegExp,
  trashNavRegExp
} from './helpers'

describe('findDownloadsSubfolderId', () => {
  const downloadsFolder = { _id: 'downloads', path: '/Downloads' }

  it('should return the id of a folder inside the downloads folder', () => {
    expect(
      findDownloadsSubfolderId(downloadsFolder, {
        _id: 'invoices',
        path: '/Downloads/Mail/Invoices'
      })
    ).toBe('invoices')
  })

  it('should return nothing for a folder outside of the downloads folder', () => {
    expect(
      findDownloadsSubfolderId(downloadsFolder, {
        _id: 'other',
        path: '/Downloads 2/Mail'
      })
    ).toBe(null)
    expect(findDownloadsSubfolderId(downloadsFolder, downloadsFolder)).toBe(
      null
    )
  })

  it('should return nothing while a folder is unknown', () => {
    expect(findDownloadsSubfolderId(downloadsFolder, undefined)).toBe(null)
    expect(
      findDownloadsSubfolderId(null, { _id: 'mail', path: '/Downloads/Mail' })
    ).toBe(null)
  })
})

describe('makeDriveNavRegExp', () => {
  it('should match every folder when no folder is excluded', () => {
    const driveRegExp = makeDriveNavRegExp([])

    expect(driveRegExp.test('/folder')).toBe(true)
    expect(driveRegExp.test('/folder/abc')).toBe(true)
    expect(driveRegExp.test('/nextcloud/abc')).toBe(true)
    expect(driveRegExp.test('/recent')).toBe(false)
  })

  it('should leave the excluded folders to their own navigation item', () => {
    const driveRegExp = makeDriveNavRegExp(['abc', 'def'])

    expect(driveRegExp.test('/folder')).toBe(true)
    expect(driveRegExp.test('/folder/ghi')).toBe(true)
    expect(driveRegExp.test('/folder/abc')).toBe(false)
    expect(driveRegExp.test('/folder/def/file/ghi')).toBe(false)
    expect(driveRegExp.test('/folder/abcd')).toBe(true)
  })

  // Issue 4583: one active sidebar entry per route
  it('should not match a folder shown under another section', () => {
    const paths = [
      '/sharings/by-me/folder/abc',
      '/sharings/with-me/folder/abc/file/ghi'
    ]

    for (const excludedIds of [[], ['def']]) {
      const driveRegExp = makeDriveNavRegExp(excludedIds)

      for (const path of paths) {
        expect(driveRegExp.test(path)).toBe(false)
      }
    }
  })
})

describe('makeFoldersNavRegExp', () => {
  it('should match the folders and the files opened in them', () => {
    const foldersRegExp = makeFoldersNavRegExp(['abc', 'def'])

    expect(foldersRegExp.test('/folder/abc')).toBe(true)
    expect(foldersRegExp.test('/folder/def/file/ghi')).toBe(true)
    expect(foldersRegExp.test('/folder/ghi')).toBe(false)
    expect(foldersRegExp.test('/folder/abcd')).toBe(false)
    expect(foldersRegExp.test('/folder')).toBe(false)
  })

  it('should not match the folders shown under another section', () => {
    const foldersRegExp = makeFoldersNavRegExp(['abc'])

    expect(foldersRegExp.test('/sharings/by-me/folder/abc')).toBe(false)
  })
})

describe('trashNavRegExp', () => {
  it('should match the bin and leave the Nextcloud bin to the drive', () => {
    expect(trashNavRegExp.test('/trash/abc')).toBe(true)
    expect(trashNavRegExp.test('/nextcloud/abc/trash')).toBe(false)
    expect(makeDriveNavRegExp([]).test('/nextcloud/abc/trash')).toBe(true)
  })
})
