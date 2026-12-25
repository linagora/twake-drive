import { render, fireEvent, screen, waitFor, act } from '@testing-library/react'
import React from 'react'
import { useOnline } from 'rooks'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'

import { RenameInput } from './RenameInput'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

const showAlert = jest.fn()

jest.mock('rooks', () => ({
  ...jest.requireActual('rooks'),
  useOnline: jest.fn()
}))
jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Alert'),
  __esModule: true,
  useAlert: jest.fn()
}))
describe('RenameInput', () => {
  let client
  let onAbort
  let file
  let mockCollection
  let mockSharingsCollection

  beforeEach(() => {
    jest.resetAllMocks()
    flag.mockReturnValue(false)
    mockCollection = {
      update: jest.fn(async doc => ({ data: doc }))
    }
    mockSharingsCollection = {
      renameSharedDrive: jest.fn()
    }
    client = {
      ...createMockClient({}),
      collection: jest
        .fn()
        .mockImplementation(name =>
          name === 'io.cozy.sharings' ? mockSharingsCollection : mockCollection
        )
    }
    onAbort = jest.fn()
    // Default file without driveId for backward compatibility
    file = {
      ...generateFile({ i: '10', type: 'file' }),
      meta: { rev: '1' },
      _id: 'file123',
      _type: 'io.cozy.files'
      // No driveId by default for backward compatibility
    }
    useAlert.mockReturnValue({ showAlert })
  })

  const setup = ({ file }) => {
    return render(
      <AppLike client={client}>
        <RenameInput file={file} onAbort={onAbort} />
      </AppLike>
    )
  }

  it('tests the component', async () => {
    const { getByText } = setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    fireEvent.change(inputNode, { target: { value: 'new Name.pdf' } })
    expect(inputNode.value).toBe('new Name.pdf')
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })
    // For backward compatibility, don't expect driveId in the collection call
    expect(client.collection).toHaveBeenCalledWith('io.cozy.files', {})
    expect(mockCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'new Name.pdf',
        _rev: '1'
      })
    )
    await waitFor(() => expect(onAbort).toHaveBeenCalled())

    // Check the Modal to inform that we're changing the file extension
    fireEvent.change(inputNode, { target: { value: 'new Name.txt' } })
    expect(inputNode.value).toBe('new Name.txt')
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })
    await waitFor(() => screen.getByRole('dialog'))

    fireEvent.click(getByText('Continue'))
    // For backward compatibility, don't expect driveId in the collection call
    expect(client.collection).toHaveBeenCalledWith('io.cozy.files', {})
    expect(mockCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'new Name.txt',
        _rev: '1'
      })
    )
    await waitFor(() => expect(onAbort).toHaveBeenCalled())
  })

  it('works without meta rev', async () => {
    // Test with file that doesn't have meta.rev but has _rev
    const fileWithoutMetaRev = {
      ...file,
      _rev: '2',
      meta: {}
    }
    setup({ file: fileWithoutMetaRev })
    const inputNode = document.getElementsByTagName('input')[0]

    await act(async () => {
      fireEvent.change(inputNode, { target: { value: 'new Name.pdf' } })
      fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })
    })
    // For backward compatibility, don't expect driveId in the collection call
    expect(client.collection).toHaveBeenCalledWith('io.cozy.files', {})
    expect(mockCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'new Name.pdf',
        _rev: '2'
      })
    )
  })

  it('works with driveId', async () => {
    // Test with explicit driveId
    const fileWithDriveId = {
      ...file,
      driveId: 'special-drive-123',
      _rev: '3',
      meta: { rev: '3' }
    }
    setup({ file: fileWithDriveId })
    const inputNode = document.getElementsByTagName('input')[0]

    await act(async () => {
      fireEvent.change(inputNode, { target: { value: 'drive-file.pdf' } })
      fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })
    })

    // Should include the driveId in the collection options
    expect(client.collection).toHaveBeenCalledWith('io.cozy.files', {
      driveId: 'special-drive-123'
    })

    // Should include the file in the update with the correct _rev
    expect(mockCollection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'drive-file.pdf',
        _rev: '3',
        driveId: 'special-drive-123'
      })
    )
  })

  it('puts the renamed file in the store', async () => {
    setup({ file: { ...file, id: 'file123', driveId: 'drive-1' } })
    const inputNode = document.getElementsByTagName('input')[0]

    fireEvent.change(inputNode, { target: { value: 'renamed.pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() =>
      expect(
        client.store.getState().cozy.documents['io.cozy.files']?.file123?.name
      ).toBe('renamed.pdf')
    )
  })

  it('warns before editing a shared pointer and persists only after confirmation', async () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    setup({ file: { ...file, id: 'file123', driveId: 'drive-1', pointer: {} } })

    expect(
      screen.getByText(/changes its name for everyone/)
    ).toBeInTheDocument()
    expect(screen.getByText(/title in its original app/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBe(null)
    expect(mockCollection.update).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'renamed.pdf' } })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })

    await waitFor(() =>
      expect(
        client.store.getState().cozy.documents['io.cozy.files']?.file123?.name
      ).toBe('renamed.pdf')
    )
  })

  it('keeps the rename input open when the warning dialog restores focus to its opener', async () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const Harness = () => {
      const [renaming, setRenaming] = React.useState(false)
      return (
        <>
          <button onClick={() => setRenaming(true)}>Row menu</button>
          {renaming && (
            <RenameInput
              file={{ ...file, driveId: 'drive-1', pointer: {} }}
              onAbort={() => setRenaming(false)}
            />
          )}
        </>
      )
    }
    render(
      <AppLike client={client}>
        <Harness />
      </AppLike>
    )
    const toggle = screen.getByRole('button', { name: 'Row menu' })
    toggle.focus()
    fireEvent.click(toggle)

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50))
    })

    expect(screen.getByRole('textbox')).toHaveFocus()
    expect(mockCollection.update).not.toHaveBeenCalled()
  })

  it('cancels the shared pointer warning without entering rename mode', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const ClosingRename = () => {
      const [open, setOpen] = React.useState(true)
      return open ? (
        <RenameInput
          file={{ ...file, driveId: 'drive-1', pointer: {} }}
          onAbort={() => setOpen(false)}
        />
      ) : (
        <span>Original name: {file.name}</span>
      )
    }
    render(
      <AppLike client={client}>
        <ClosingRename />
      </AppLike>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText(`Original name: ${file.name}`)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBe(null)
    expect(screen.queryByRole('dialog')).toBe(null)
    expect(mockCollection.update).not.toHaveBeenCalled()
  })

  it.each([
    ['ordinary shared file', { driveId: 'drive-1' }, true],
    ['personal pointer', { pointer: {} }, true],
    ['flag disabled', { driveId: 'drive-1', pointer: {} }, false]
  ])('does not warn for %s', (_, extra, enabled) => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled' && enabled)
    setup({ file: { ...file, ...extra } })
    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(screen.queryByText(/changes its name for everyone/)).toBe(null)
  })

  it('should alert error on illegal characters', async () => {
    setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    mockCollection.update.mockRejectedValueOnce({
      message: 'Invalid filename containing illegal character(s): /'
    })

    fireEvent.change(inputNode, { target: { value: 'new/Name.pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() => {
      expect(showAlert).toHaveBeenCalledTimes(1)
      expect(showAlert).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'error', duration: 4000 })
      )
    })
  })

  it('should alert error on incorrect file name', async () => {
    setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    mockCollection.update.mockRejectedValueOnce({
      message: 'Invalid filename: .'
    })

    fireEvent.change(inputNode, { target: { value: '..pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() => {
      expect(showAlert).toHaveBeenCalledTimes(1)
      expect(showAlert).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'error' })
      )
    })
  })

  it('should alert error on missing file name', async () => {
    setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    mockCollection.update.mockRejectedValueOnce({
      message: 'Missing name argument'
    })

    fireEvent.change(inputNode, { target: { value: '   .pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() => {
      expect(showAlert).toHaveBeenCalledTimes(1)
      expect(showAlert).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'error' })
      )
    })
  })

  it('should alert network error when detected by useOnline', async () => {
    useOnline.mockReturnValue(false)
    setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    fireEvent.change(inputNode, { target: { value: '   .pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() => {
      expect(showAlert).toHaveBeenCalledTimes(1)
      expect(showAlert).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'error' })
      )
    })
  })

  it('should alert network error when not detected by useOnline', async () => {
    setup({ file })
    const inputNode = document.getElementsByTagName('input')[0]

    mockCollection.update.mockRejectedValueOnce({
      message: 'NetworkError when attempting to fetch resource.'
    })

    fireEvent.change(inputNode, { target: { value: '   .pdf' } })
    fireEvent.keyDown(inputNode, { key: 'Enter', code: 'Enter', keyCode: 13 })

    await waitFor(() => {
      expect(showAlert).toHaveBeenCalledTimes(1)
      expect(showAlert).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'error' })
      )
    })
  })
})
