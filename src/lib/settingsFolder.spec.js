import { isInFolders, makeSettingsFolderIds } from './settingsFolder'

describe('makeSettingsFolderIds', () => {
  it('keeps /Settings and its subfolders, not its siblings', () => {
    const folders = [
      { _id: 'settings', path: '/Settings' },
      { _id: 'home', path: '/Settings/Home' },
      { _id: 'old-apps', path: '/Settings/Home/Old apps' },
      { _id: 'sibling', path: '/Settings 2' }
    ]

    expect(makeSettingsFolderIds(folders)).toEqual(
      new Set(['settings', 'home', 'old-apps'])
    )
  })
})

describe('isInFolders', () => {
  it('tells whether the folder of a file is one of the given folders', () => {
    const folderIds = new Set(['home'])

    expect(isInFolders(folderIds, { dir_id: 'home' })).toBe(true)
    expect(isInFolders(folderIds, { dir_id: 'documents' })).toBe(false)
    expect(isInFolders(null, { dir_id: 'home' })).toBe(false)
  })
})
