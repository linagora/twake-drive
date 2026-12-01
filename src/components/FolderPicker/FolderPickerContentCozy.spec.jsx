import { render, screen } from '@testing-library/react'
import React from 'react'

import { useQuery } from 'cozy-client'

import { FolderPickerContentCozy } from './FolderPickerContentCozy'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: jest.fn()
}))

jest.mock('./FolderPickerListItem', () => ({
  FolderPickerListItem: ({ file }) => <li>{file.name}</li>
}))

jest.mock('@/components/FolderPicker/FolderPickerAddFolderItem', () => ({
  FolderPickerAddFolderItem: () => null
}))

jest.mock('@/components/FolderPicker/FolderPickerContentLoader', () => ({
  FolderPickerContentLoader: ({ hasNoData, children }) =>
    hasNoData ? 'empty' : children
}))

jest.mock('@/components/FolderPicker/FolderPickerContentLoadMore', () => ({
  FolderPickerContentLoadMore: ({ hasMore }) => (hasMore ? 'load more' : null)
}))

const sharingShortcut = {
  _id: 'sharing-shortcut',
  name: 'Team.url',
  class: 'shortcut',
  metadata: { sharing: { status: 'seen' } }
}

const setup = ({ data, hasMore = false }) => {
  useQuery.mockReturnValue({ fetchStatus: 'loaded', data, hasMore })
  render(
    <FolderPickerContentCozy
      folder={{ _id: 'folder-id', _type: 'io.cozy.files' }}
      entries={[]}
      navigateTo={jest.fn()}
      isFolderCreationDisplayed={false}
      hideFolderCreation={jest.fn()}
    />
  )
}

describe('FolderPickerContentCozy', () => {
  it('does not list the sharing shortcuts of the folder', () => {
    setup({
      data: [
        { _id: 'folder', name: 'Photos', type: 'directory' },
        { _id: 'bookmark', name: 'Bookmark.url', class: 'shortcut' },
        sharingShortcut
      ]
    })

    expect(screen.queryByText('Photos')).toBeInTheDocument()
    expect(screen.queryByText('Bookmark.url')).toBeInTheDocument()
    expect(screen.queryByText('Team.url')).toBe(null)
  })

  it('shows a folder of sharing shortcuts as empty', () => {
    setup({ data: [sharingShortcut] })

    expect(screen.queryByText('empty')).toBeInTheDocument()
  })

  it('still loads more after a page of sharing shortcuts', () => {
    setup({ data: [sharingShortcut], hasMore: true })

    expect(screen.queryByText('load more')).toBeInTheDocument()
  })
})
