import { render } from '@testing-library/react'
import React from 'react'

import { useQuery } from 'cozy-client'

import FilesViewerDrive from './FilesViewerDrive'

const mockFilesViewer = jest.fn(() => null)

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn()
}))

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: jest.fn()
}))

jest.mock('@/hooks', () => ({
  useCurrentFolderId: () => 'folder-id',
  useFolderSort: () => [{ attribute: 'name', order: 'asc' }]
}))

jest.mock('@/modules/viewer/FilesViewer', () => ({
  __esModule: true,
  default: props => mockFilesViewer(props)
}))

describe('FilesViewerDrive', () => {
  it('does not browse the sharing shortcuts of the folder', () => {
    const file = { _id: 'file', name: 'a.txt' }
    const bookmark = { _id: 'bookmark', name: 'b.url', class: 'shortcut' }
    useQuery.mockReturnValue({
      data: [
        file,
        {
          _id: 'sharing-shortcut',
          name: 'Team.url',
          class: 'shortcut',
          metadata: { sharing: { status: 'seen' } }
        },
        bookmark
      ]
    })

    render(<FilesViewerDrive />)

    expect(mockFilesViewer.mock.calls.at(-1)[0].files).toEqual([file, bookmark])
  })
})
