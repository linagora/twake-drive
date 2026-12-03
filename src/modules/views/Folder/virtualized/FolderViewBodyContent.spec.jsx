import { act, render } from '@testing-library/react'
import React, { useState } from 'react'
import { createStore } from 'redux'

import { createMockClient } from 'cozy-client'
import { SharingContext } from 'cozy-sharing'

import FolderViewBodyContent from './FolderViewBodyContent'
import AppLike from 'test/components/AppLike'

import { LoadedSharingProvider } from '@/lib/LoadedSharingContext'
import Table from '@/modules/views/Folder/virtualized/Table'

jest.mock('@/modules/views/Folder/virtualized/Table', () => {
  const React = require('react')
  const mockRenderTable = jest.fn(() => null)
  return {
    __esModule: true,
    default: Object.assign(
      React.forwardRef((props, ref) => mockRenderTable(props, ref)),
      { mockRenderTable }
    )
  }
})
jest.mock('@/modules/selection/SelectionBar', () => () => null)
jest.mock(
  '@/modules/selection/RectangularSelection',
  () =>
    ({ children }) =>
      children
)

const client = createMockClient({})
const store = createStore(() => ({
  filelist: { isTypingNewFolderName: false }
}))
const props = {
  currentFolderId: 'folder',
  actions: [],
  columns: [],
  queryResults: [],
  canDrag: true,
  refreshFolderContent: null
}

let renderSharings

// A new sharing context renders its consumers only, as SharingProvider does
const Sharings = ({ children }) => {
  const [value, setValue] = useState({ allLoaded: true, sharedPaths: [] })
  renderSharings = () => setValue({ ...value })
  return (
    <SharingContext.Provider value={value}>
      <LoadedSharingProvider>{children}</LoadedSharingProvider>
    </SharingContext.Provider>
  )
}

describe('FolderViewBodyContent', () => {
  it('keeps the drag props when the sharing context renders again', () => {
    render(
      <AppLike client={client} store={store}>
        <Sharings>
          <FolderViewBodyContent {...props} />
        </Sharings>
      </AppLike>
    )
    const { dragProps } = Table.mockRenderTable.mock.calls.at(-1)[0]

    act(() => renderSharings())

    expect(Table.mockRenderTable.mock.calls.at(-1)[0].dragProps).toBe(dragProps)
  })
})
