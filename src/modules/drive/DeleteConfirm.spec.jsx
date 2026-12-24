import { render, fireEvent, waitFor, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import { DeleteConfirm } from './DeleteConfirm'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { trashFiles } from '@/modules/actions/utils'

const setSelectedItems = jest.fn()

jest.mock('modules/selection/SelectionProvider', () => ({
  ...jest.requireActual('modules/selection/SelectionProvider'),
  useSelectionContext: () => ({
    setSelectedItems
  })
}))

jest.mock('modules/actions/utils', () => ({
  trashFiles: jest.fn().mockResolvedValue({})
}))

describe('DeleteConfirm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    flag.mockReturnValue(false)
  })

  const setup = (files, driveId) => {
    const client = createMockClient({})
    const afterConfirmation = jest.fn()
    const onClose = jest.fn()

    const renderResult = render(
      <AppLike client={client}>
        <DeleteConfirm
          files={files}
          driveId={driveId}
          afterConfirmation={afterConfirmation}
          onClose={onClose}
        />
      </AppLike>
    )

    return { client, afterConfirmation, onClose, ...renderResult }
  }

  it.each([false, true])(
    'warns for shared pointers, including a mixed selection (%s)',
    mixed => {
      flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
      const pointer = {
        ...generateFile({ i: '11', type: 'file' }),
        _type: 'io.cozy.files',
        driveId: 'drive-1',
        pointer: {}
      }
      const ordinary = generateFile({ i: '12', type: 'file' })
      setup(mixed ? [ordinary, pointer] : [pointer])
      expect(
        screen.getByText(/removes them from the shared drive for everyone/)
      ).toBeInTheDocument()
      expect(screen.getByText(/not necessarily deleted/)).toBeInTheDocument()
      expect(trashFiles).not.toHaveBeenCalled()
    }
  )

  it('uses the shared-drive context when the listed pointer has no driveId', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    setup(
      [
        {
          ...generateFile({ i: '11', type: 'file' }),
          _type: 'io.cozy.files',
          pointer: {}
        }
      ],
      'drive-1'
    )
    expect(
      screen.getByText(/removes them from the shared drive for everyone/)
    ).toBeInTheDocument()
  })

  it.each([
    ['ordinary shared file', { driveId: 'drive-1' }, true],
    ['personal pointer', { pointer: {} }, true],
    ['flag disabled', { driveId: 'drive-1', pointer: {} }, false]
  ])('keeps the existing confirmation for %s', (_, extra, enabled) => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled' && enabled)
    setup([
      {
        ...generateFile({ i: '11', type: 'file' }),
        _type: 'io.cozy.files',
        ...extra
      }
    ])
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
    expect(
      screen.queryByText(/removes them from the shared drive for everyone/)
    ).toBe(null)
  })

  it('cancels a mixed selection without removing either entry', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const files = [
      {
        ...generateFile({ i: '11', type: 'file' }),
        _type: 'io.cozy.files',
        driveId: 'drive-1',
        pointer: {}
      },
      generateFile({ i: '12', type: 'file' })
    ]
    const Selection = () => {
      const [open, setOpen] = React.useState(true)
      return (
        <>
          <ul>
            {files.map(file => (
              <li key={file.id}>{file.name}</li>
            ))}
          </ul>
          {open && (
            <DeleteConfirm
              files={files}
              onClose={() => setOpen(false)}
              afterConfirmation={() => {}}
            />
          )}
        </>
      )
    }
    render(
      <AppLike client={createMockClient({})}>
        <Selection />
      </AppLike>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBe(null)
    for (const file of files)
      expect(screen.getByText(file.name)).toBeInTheDocument()
    expect(trashFiles).not.toHaveBeenCalled()
  })

  it('tests the component', async () => {
    const files = [generateFile({ i: '10', type: 'file' })]
    const { client, afterConfirmation, onClose, getByText } = setup(files)

    expect(getByText('Delete foobar10?')).toBeTruthy()

    const confirmButton = getByText('Remove')
    fireEvent.click(confirmButton)

    expect(trashFiles).toHaveBeenCalledWith(
      client,
      files,
      expect.objectContaining({})
    )

    waitFor(() => {
      expect(afterConfirmation).toHaveBeenCalled()
      expect(setSelectedItems).toHaveLength(0)
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('removes only the deletes file from selection', async () => {
    const files = Array.from({ length: 10 }, (_, i) =>
      generateFile({ i: i + 1, type: 'file' })
    )
    const selectedItems = {
      [files[0].id]: files[0],
      [files[1].id]: files[1],
      [files[2].id]: files[2]
    }
    const fileToDelete = [files[4]]
    const { client, afterConfirmation, onClose, getByText } =
      setup(fileToDelete)

    expect(getByText('Delete foobar5?')).toBeTruthy()
    fireEvent.click(getByText('Remove'))

    expect(trashFiles).toHaveBeenCalledWith(
      client,
      fileToDelete,
      expect.objectContaining({})
    )

    waitFor(() => {
      expect(afterConfirmation).toHaveBeenCalled()
      expect(onClose).toHaveBeenCalled()
      expect(setSelectedItems).toHaveBeenCalledWith(expect.any(Function))

      const updateFn = setSelectedItems.mock.calls[0][0]
      const result = updateFn(selectedItems)

      expect(result).toEqual(selectedItems)
    })
  })
})
