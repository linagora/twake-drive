import { fireEvent, render, waitFor } from '@testing-library/react'
import React from 'react'

import { filePickerDoubleClickResults, filePickerLinkModes } from './constants'
import FilePicker from './index'

import { SelectionProvider } from '@/modules/selection/SelectionProvider'

jest.mock('cozy-client', () => ({
  models: {
    file: {
      isDirectory: item => item?.type === 'directory',
      isFile: item => item?.type === 'file'
    }
  }
}))

const mockShowAlert = jest.fn()

jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: () => ({ showAlert: mockShowAlert })
}))

jest.mock('./FilePickerHeader', () => ({ activeSection, onSectionChange }) => (
  <div data-testid="file-picker-header-inner">
    <span data-testid="active-section">{activeSection}</span>
    <button
      type="button"
      data-testid="drive-section-btn"
      onClick={() => onSectionChange('drive')}
    >
      Drive
    </button>
    <button
      type="button"
      data-testid="sharings-section-btn"
      onClick={() => onSectionChange('sharings')}
    >
      Sharings
    </button>
  </div>
))

jest.mock('@/components/FilePicker/FilePicker', () => {
  const React = require('react')

  const file = {
    _id: 'file-id',
    type: 'file',
    name: 'file.pdf',
    size: 1024
  }

  const secondFile = {
    _id: 'second-file-id',
    type: 'file',
    name: 'second-file.pdf',
    size: 2048
  }

  const imageFile = {
    _id: 'image-file-id',
    type: 'file',
    name: 'image.png',
    size: 1024,
    mime: 'image/png'
  }

  const folder = {
    _id: 'folder-id',
    id: 'folder-id',
    type: 'directory',
    name: 'Folder'
  }

  return {
    FilePicker: ({
      selectableTypes,
      selectedItems,
      onSelectionChange,
      onLocationChange,
      onFileDoubleClick,
      error,
      renderHeader,
      onReadyToUse
    }) => {
      const [location, setLocation] = React.useState({
        section: 'drive',
        folderId: 'io.cozy.files.root-dir'
      })
      const handleSectionChange = section => {
        setLocation({
          section,
          folderId:
            section === 'drive'
              ? 'io.cozy.files.root-dir'
              : 'file-picker-sharings-root'
        })
        onSelectionChange([])
        onLocationChange()
      }
      const navigateTo = item => {
        setLocation(current => ({ ...current, folderId: item._id }))
        onSelectionChange([])
        onLocationChange()
      }

      return (
        <>
          {renderHeader({
            activeSection: location.section,
            onSectionChange: handleSectionChange
          })}
          <div>
            <span data-testid="body-section">{location.section}</span>
            <span data-testid="body-folder-id">{location.folderId}</span>
            <span data-testid="body-section-changing">false</span>
            <span data-testid="folder-selectable">
              {selectableTypes.includes('folder') ? 'true' : 'false'}
            </span>
            {error && <div data-testid="file-picker-error">{error}</div>}
            <button
              type="button"
              data-testid="ready-btn"
              onClick={onReadyToUse}
            >
              Ready
            </button>
            <button
              type="button"
              data-testid="select-file-btn"
              onClick={() => onSelectionChange([file])}
            >
              Select file
            </button>
            <button
              type="button"
              data-testid="select-second-file-btn"
              onClick={() => onSelectionChange([file, secondFile])}
            >
              Select second file
            </button>
            <button
              type="button"
              data-testid="select-image-file-btn"
              onClick={() => onSelectionChange([imageFile])}
            >
              Select image file
            </button>
            <button
              type="button"
              data-testid="select-folder-btn"
              onClick={() => onSelectionChange([folder])}
            >
              Select folder
            </button>
            <button
              type="button"
              data-testid="select-file-and-folder-btn"
              onClick={() => onSelectionChange([file, folder])}
            >
              Select file and folder
            </button>
            <button
              type="button"
              data-testid="navigate-folder-btn"
              onClick={() => navigateTo(folder)}
            >
              Navigate folder
            </button>
            {onFileDoubleClick && (
              <button
                type="button"
                data-testid="double-click-file-btn"
                onClick={() => onFileDoubleClick(file)}
              >
                Double-click file
              </button>
            )}
            <span data-testid="selected-count">{selectedItems.length}</span>
          </div>
        </>
      )
    }
  }
})

jest.mock(
  './FilePickerFooter',
  () =>
    ({
      onConfirm,
      publicLinkState,
      downloadLinkState,
      documentsState,
      publicLinkAction,
      downloadLinkAction,
      documentsAction
    }) => (
      <div>
        {documentsAction && (
          <button
            type="button"
            data-testid="documents-btn"
            disabled={documentsState?.disabled}
            onClick={() => onConfirm('documents')}
          >
            {documentsAction.label || 'Documents'}
          </button>
        )}
        {publicLinkAction && (
          <button
            type="button"
            data-testid="public-link-btn"
            disabled={publicLinkState?.disabled}
            onClick={() => onConfirm('public-link')}
          >
            {publicLinkAction.label || 'Public link'}
          </button>
        )}
        {downloadLinkAction && (
          <button
            type="button"
            data-testid="temporary-download-link-btn"
            disabled={downloadLinkState?.disabled}
            onClick={() => onConfirm('temporary-download-link')}
          >
            {downloadLinkAction.label || 'Temporary link'}
          </button>
        )}
      </div>
    )
)

jest.mock('./LinkAccessModal', () => ({
  LinkAccessModal: ({ selectedItems, onCancel, onConfirm }) => (
    <div data-testid="link-access-modal">
      <span>{selectedItems.map(item => item.name).join(', ')}</span>
      <button type="button" onClick={onCancel}>
        Cancel link access
      </button>
      <button
        type="button"
        data-testid="confirm-link-access-btn"
        onClick={() =>
          onConfirm(
            selectedItems.map(item => ({
              documentId: item._id,
              url: `https://${item._id}`
            }))
          )
        }
      >
        Confirm link access
      </button>
    </div>
  )
}))

const FilePickerWrapper = ({ children }) => (
  <SelectionProvider clearOnLocationChange={false}>
    {children}
  </SelectionProvider>
)

describe('FilePicker', () => {
  const mockOnChange = jest.fn()
  const mockOnFileDoubleClick = jest.fn()
  const mockOnClose = jest.fn()

  const setup = ({
    filePickerConfig,
    multiple = false,
    onFileDoubleClick,
    onClose,
    onReadyToUse,
    accept
  } = {}) => {
    return render(
      <FilePickerWrapper>
        <FilePicker
          onChange={mockOnChange}
          onFileDoubleClick={onFileDoubleClick ?? mockOnFileDoubleClick}
          onClose={onClose ?? mockOnClose}
          onReadyToUse={onReadyToUse}
          filePickerConfig={filePickerConfig}
          multiple={multiple}
          accept={accept}
        />
      </FilePickerWrapper>
    )
  }

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('should pass confirmation errors to the body and retain selection', async () => {
    mockOnChange.mockResolvedValueOnce('ITEM_NOT_FOUND')
    const { getByTestId, queryByTestId } = setup()

    fireEvent.click(getByTestId('select-file-btn'))
    fireEvent.click(getByTestId('temporary-download-link-btn'))

    await waitFor(() =>
      expect(getByTestId('file-picker-error')).toHaveTextContent(
        'ITEM_NOT_FOUND'
      )
    )
    expect(getByTestId('temporary-download-link-btn')).not.toBeDisabled()
    expect(mockOnChange).toHaveBeenCalledWith(
      {
        _id: 'file-id',
        type: 'file',
        name: 'file.pdf',
        size: 1024
      },
      filePickerLinkModes.TEMPORARY_DOWNLOAD_LINK
    )

    fireEvent.click(getByTestId('navigate-folder-btn'))
    expect(queryByTestId('file-picker-error')).toBe(null)
  })

  it('should ignore a second public-link confirmation while the first is in-flight', async () => {
    let resolveFirst
    mockOnChange.mockReturnValue(
      new Promise(resolve => {
        resolveFirst = resolve
      })
    )
    const { getByTestId, findByTestId } = setup()

    fireEvent.click(getByTestId('select-file-btn'))
    fireEvent.click(getByTestId('public-link-btn'))

    await findByTestId('link-access-modal')
    fireEvent.click(getByTestId('confirm-link-access-btn'))
    fireEvent.click(getByTestId('confirm-link-access-btn'))

    expect(mockOnChange).toHaveBeenCalledTimes(1)

    resolveFirst(null)
    await waitFor(() => expect(mockShowAlert).not.toHaveBeenCalled())
  })

  it('should keep link access open when link generation fails', async () => {
    mockOnChange.mockResolvedValueOnce('SHARING_LINK_FAILED')
    const { getByTestId, findByTestId } = setup()

    fireEvent.click(getByTestId('select-file-btn'))
    fireEvent.click(getByTestId('public-link-btn'))

    await findByTestId('link-access-modal')
    fireEvent.click(getByTestId('confirm-link-access-btn'))

    await waitFor(() =>
      expect(mockShowAlert).toHaveBeenCalledWith({
        message: 'SHARING_LINK_FAILED',
        severity: 'error'
      })
    )
  })

  it('forwards onReadyToUse to the shared file picker', () => {
    const onReadyToUse = jest.fn()
    const { getByTestId } = setup({ onReadyToUse })

    fireEvent.click(getByTestId('ready-btn'))

    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })

  describe('double-click action', () => {
    it('should display error when onFileDoubleClick rejects', async () => {
      mockOnFileDoubleClick.mockRejectedValue(new Error('sharing failed'))
      const { getByTestId, queryByTestId } = setup()

      fireEvent.click(getByTestId('double-click-file-btn'))

      await waitFor(() =>
        expect(getByTestId('file-picker-error')).toBeInTheDocument()
      )
      expect(queryByTestId('link-access-modal')).toBeNull()
      expect(mockOnChange).not.toHaveBeenCalled()
    })

    it('should delegate download link generation when sharing is unavailable', async () => {
      mockOnFileDoubleClick.mockResolvedValue(null)
      const { getByTestId, queryByTestId } = setup({
        filePickerConfig: {
          sharingLink: null,
          downloadLink: { allowFolder: false }
        }
      })

      fireEvent.click(getByTestId('double-click-file-btn'))

      await waitFor(() =>
        expect(mockOnFileDoubleClick).toHaveBeenCalledWith(
          { _id: 'file-id', type: 'file', name: 'file.pdf', size: 1024 },
          filePickerLinkModes.TEMPORARY_DOWNLOAD_LINK
        )
      )
      expect(queryByTestId('link-access-modal')).toBeNull()
      expect(mockOnChange).not.toHaveBeenCalled()
    })

    it('should do nothing when neither action is configured', () => {
      const { getByTestId, queryByTestId } = setup({
        filePickerConfig: {
          sharingLink: null,
          downloadLink: null
        }
      })

      fireEvent.click(getByTestId('double-click-file-btn'))

      expect(mockOnFileDoubleClick).not.toHaveBeenCalled()
      expect(mockOnChange).not.toHaveBeenCalled()
      expect(queryByTestId('file-picker-error')).toBeNull()
    })

    it('should ignore file rejected by accept filter', () => {
      const { getByTestId } = setup({ accept: 'image/*' })

      fireEvent.click(getByTestId('double-click-file-btn'))

      expect(mockOnFileDoubleClick).not.toHaveBeenCalled()
      expect(mockOnChange).not.toHaveBeenCalled()
    })

    it('should block repeated double-clicks during processing', async () => {
      // First call never resolves — lock stays engaged
      let resolveFirst
      mockOnFileDoubleClick.mockReturnValue(
        new Promise(resolve => {
          resolveFirst = resolve
        })
      )
      const { getByTestId } = setup()

      fireEvent.click(getByTestId('double-click-file-btn'))
      fireEvent.click(getByTestId('double-click-file-btn'))
      fireEvent.click(getByTestId('double-click-file-btn'))

      expect(mockOnFileDoubleClick).toHaveBeenCalledTimes(1)

      resolveFirst(filePickerDoubleClickResults.OPEN_MODAL)
      await waitFor(() =>
        expect(getByTestId('link-access-modal')).toBeInTheDocument()
      )
    })

    it('should release lock after error so user can retry', async () => {
      mockOnFileDoubleClick.mockResolvedValueOnce('SHARING_LINK_FAILED')
      const { getByTestId, queryByTestId } = setup()

      fireEvent.click(getByTestId('double-click-file-btn'))

      await waitFor(() =>
        expect(getByTestId('file-picker-error')).toBeInTheDocument()
      )

      // Second double-click should trigger a new call
      mockOnFileDoubleClick.mockResolvedValueOnce(
        filePickerDoubleClickResults.OPEN_MODAL
      )
      fireEvent.click(getByTestId('double-click-file-btn'))

      await waitFor(() =>
        expect(getByTestId('link-access-modal')).toBeInTheDocument()
      )
      expect(queryByTestId('file-picker-error')).toBeNull()
      expect(mockOnFileDoubleClick).toHaveBeenCalledTimes(2)
    })
  })
})
