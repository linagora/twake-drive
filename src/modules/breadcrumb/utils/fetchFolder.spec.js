import { fetchFolder } from './fetchFolder'

import { buildFileOrFolderByIdQuery } from '@/queries'

jest.mock('queries')

describe('fetchFolder', () => {
  const folderReturnedByCozyClient = 'folder'
  const result = { data: folderReturnedByCozyClient }
  const client = {
    fetchQueryAndGetFromState: jest.fn().mockReturnValue(result)
  }
  const folderId = '1234'
  const definition = jest.fn().mockReturnValue('definition')

  beforeEach(() => {
    buildFileOrFolderByIdQuery.mockReturnValue({
      definition: definition,
      options: 'options'
    })
  })

  it('should return answer from fetchQueryAndGetFromState', async () => {
    // When
    const folder = await fetchFolder({ client, folderId })

    // Then
    expect(folder).toEqual(folderReturnedByCozyClient)
  })
})
