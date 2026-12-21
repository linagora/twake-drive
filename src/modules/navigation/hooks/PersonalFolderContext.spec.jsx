import reducer, {
  getSharingById,
  isOwner,
  receiveSharings
} from 'cozy-sharing/dist/state'

import { hasPersonalFolderAncestry } from './PersonalFolderContext'

import { ROOT_DIR_ID } from '@/constants/config'

const getState = owners =>
  reducer(
    undefined,
    receiveSharings({
      instanceUri: 'https://drive.example.org',
      sharings: owners.map((owner, index) => ({
        id: `share-${index}`,
        type: 'io.cozy.sharings',
        attributes: {
          owner,
          members: [
            { status: 'owner', instance: 'https://owner.example.org' },
            { status: 'ready', instance: 'https://drive.example.org' }
          ],
          rules: [{ doctype: 'io.cozy.files', values: ['shared-root'] }]
        }
      })),
      permissions: []
    })
  )

const getFolder = id =>
  ({
    child: { type: 'directory', dir_id: 'shared-root' },
    'shared-root': {
      type: 'directory',
      dir_id: ROOT_DIR_ID,
      relationships: {
        referenced_by: { data: [{ id: 'share-0', type: 'io.cozy.sharings' }] }
      }
    }
  })[id]

it.each([
  ['a received root', [false], false],
  ['a root shared by its owner', [true], true],
  ['a root indexed as both outgoing and received', [true, false], false],
  ['a tagged root not yet indexed', [], false]
])(
  'classifies a child of %s using the real sharing index',
  (_, owners, expected) => {
    const state = getState(owners)
    const sharing = {
      ...state,
      allLoaded: true,
      getSharingById: id => getSharingById(state, id)
    }
    expect(isOwner(state, 'child')).toBe(true)
    expect(
      hasPersonalFolderAncestry({ folderId: 'child', getFolder, sharing })
    ).toBe(expected)
  }
)

it('requires a complete cached chain to the personal root', () => {
  const state = getState([true])
  const sharing = {
    ...state,
    allLoaded: true,
    getSharingById: id => getSharingById(state, id)
  }

  expect(
    hasPersonalFolderAncestry({
      folderId: 'child',
      getFolder: id => (id === 'child' ? getFolder(id) : null),
      sharing
    })
  ).toBe(false)
})
