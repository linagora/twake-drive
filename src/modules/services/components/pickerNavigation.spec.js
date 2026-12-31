import flag from 'cozy-flags'

import { initializePickerNavigation } from './pickerNavigation'

import {
  buildContentFolderQuery,
  buildCurrentFolderQuery
} from '@/components/FilePicker/queries'

jest.mock('cozy-flags', () => jest.fn())
jest.mock('cozy-logger', () => ({ warn: jest.fn(), error: jest.fn() }))

const config = { tabs: ['drive', 'recents', 'sharings'], defaultDirId: null }

describe('initializePickerNavigation', () => {
  afterEach(() => jest.clearAllMocks())

  it.each([
    [false, buildContentFolderQuery('io.cozy.files.root-dir').options.as],
    [
      true,
      buildContentFolderQuery('io.cozy.files.root-dir', {
        attribute: 'updated_at',
        order: 'desc'
      }).options.as
    ]
  ])(
    'prefetches the folder in the sort the picker shows (updated_at sort: %s), and the folder',
    async (updatedAtSort, contentAlias) => {
      flag.mockImplementation(
        name =>
          updatedAtSort && name === 'drive.default-updated-at-sort.enabled'
      )
      const client = { query: jest.fn().mockResolvedValue({ data: [] }) }

      await initializePickerNavigation(client, config)

      const aliases = client.query.mock.calls.map(([, options]) => options.as)
      expect(aliases).toEqual([
        contentAlias,
        buildCurrentFolderQuery('io.cozy.files.root-dir').options.as
      ])
    }
  )

  it('does not wait for the folder once its content is there', async () => {
    flag.mockReturnValue(false)
    const folderAlias = buildCurrentFolderQuery('io.cozy.files.root-dir')
      .options.as
    const client = {
      query: jest.fn((definition, options) =>
        options.as === folderAlias
          ? new Promise(() => {})
          : Promise.resolve({ data: [] })
      )
    }

    await expect(
      initializePickerNavigation(client, config)
    ).resolves.toMatchObject({
      initialLocation: { folderId: 'io.cozy.files.root-dir' }
    })
  })

  it('prefetches nothing when the picker opens on another tab', async () => {
    const client = { query: jest.fn() }

    await initializePickerNavigation(client, { ...config, tabs: ['recents'] })

    expect(client.query).not.toHaveBeenCalled()
  })
})
