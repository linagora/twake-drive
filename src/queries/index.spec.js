import { getIndexNameFromFields } from 'cozy-stack-client/dist/mangoIndex'

import { buildFavoritesQuery } from './index'

describe('buildFavoritesQuery', () => {
  const query = buildFavoritesQuery({
    sortAttribute: 'name',
    sortOrder: 'asc'
  }).definition()

  it.each([
    ['/.cozy_trash', false],
    ['/.cozy_trash/Projects', false],
    ['/.cozy_trash_backup', true],
    ['/xcozy_trash', true],
    ['/Projects/.cozy_trash', true]
  ])('matches favorite path %s: %s', (path, expected) => {
    const pattern = query.partialFilter.path.$or[1].$regex

    expect(new RegExp(pattern).test(path)).toBe(expected)
  })

  it('names its index without a slash, which CouchDB refuses in use_index', () => {
    const indexName = getIndexNameFromFields(
      query.indexedFields,
      query.partialFilter
    )

    expect(indexName).not.toContain('/')
  })
})
