import { fireEvent, render, screen, within } from '@testing-library/react'
import React, { forwardRef } from 'react'
import { combineReducers, createStore } from 'redux'

import { createMockClient } from 'cozy-client'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import { VirtuosoMockContext } from 'cozy-ui/transpiled/react/Table/Virtualized'

import Table from './Table'
import AppLike from 'test/components/AppLike'

import rename from '@/modules/drive/rename'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'

const makeFile = (id, size) => ({
  _id: id,
  id,
  _type: 'io.cozy.files',
  type: 'file',
  name: `${id}.txt`,
  mime: 'text/plain',
  class: 'text',
  size
})

const rows = [makeFile('file-a', '1000'), makeFile('file-b', '2000')]
const columns = [
  { id: 'size', label: 'Size', width: 80 },
  { id: 'menu', label: '', width: 60, sortable: false }
]
const dragProps = { onDrop: () => {}, dragId: 'drag-test' }

const InspectItem = forwardRef((props, ref) => (
  <ActionsMenuItem {...props} ref={ref}>
    Inspect
  </ActionsMenuItem>
))
InspectItem.displayName = 'InspectItem'

const SelectableTable = ({ actions }) => {
  const { selectedItems, isItemSelected } = useSelectionContext()

  return (
    <>
      <output data-testid="selection">
        {selectedItems.map(({ _id }) => _id).join(',')}
      </output>
      <Table
        rows={rows}
        columns={columns}
        dragProps={dragProps}
        selectedItems={selectedItems}
        isSelectedItem={({ _id }) => isItemSelected(_id)}
        actions={actions}
      />
    </>
  )
}

const getRow = id => within(document.querySelector(`[data-file-id="${id}"]`))

const setup = () => {
  const action = jest.fn()
  const actions = [
    {
      inspect: {
        name: 'inspect',
        label: 'Inspect',
        Component: InspectItem,
        action
      }
    }
  ]

  render(
    <AppLike
      client={createMockClient({})}
      store={createStore(combineReducers({ rename }))}
    >
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 400, itemHeight: 48 }}
      >
        <SelectableTable actions={actions} />
      </VirtuosoMockContext.Provider>
    </AppLike>
  )

  return { action }
}

describe('Table', () => {
  it('keeps the selection when the menu of another row is used', async () => {
    const { action } = setup()
    fireEvent.click(getRow('file-a').getByText('1 kB'))
    expect(screen.getByTestId('selection')).toHaveTextContent(/^file-a$/)

    fireEvent.click(getRow('file-b').getByRole('button', { name: 'More' }))
    const item = await screen.findByText('Inspect')
    expect(screen.getByTestId('selection')).toHaveTextContent(/^file-a$/)

    fireEvent.click(item)
    expect(action).toHaveBeenCalledTimes(1)
    expect(action.mock.calls[0][0]).toEqual([rows[1]])
    expect(screen.getByTestId('selection')).toHaveTextContent(/^file-a$/)
  })
})
