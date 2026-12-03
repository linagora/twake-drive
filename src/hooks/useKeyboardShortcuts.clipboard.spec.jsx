import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { Provider } from 'react-redux'
import { createStore } from 'redux'

import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { useKeyboardShortcuts } from './useKeyboardShortcuts.tsx'

import ClipboardProvider, {
  useClipboardContext
} from '@/contexts/ClipboardProvider'
import { useDisplayedFolder } from '@/hooks'
import { useFetchLoadedSharingContext } from '@/lib/LoadedSharingContext'
import { handlePasteOperation } from '@/modules/paste'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'

jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: jest.fn()
}))
jest.mock('twake-i18n', () => ({
  useI18n: jest.fn(),
  translate: jest.fn(key => key),
  createUseI18n: jest.fn(() => () => ({ t: key => key })),
  I18nProvider: ({ children }) => children,
  withOnlyLocales: jest.fn(() => Component => Component),
  withLocales: jest.fn(() => Component => Component),
  useExtendI18n: jest.fn()
}))
jest.mock('@/components/pushClient', () => ({ isMacOS: () => false }))
jest.mock('@/hooks', () => ({ useDisplayedFolder: jest.fn() }))
jest.mock('@/lib/LoadedSharingContext', () => ({
  useFetchLoadedSharingContext: jest.fn()
}))
jest.mock('@/modules/drive/DeleteConfirm', () => () => null)
jest.mock('@/modules/drive/rename', () => ({ startRenamingAsync: jest.fn() }))
jest.mock('@/modules/nextcloud/hooks/useNextcloudCurrentFolder', () => ({
  useNextcloudCurrentFolder: jest.fn()
}))
jest.mock('@/modules/paste', () => ({ handlePasteOperation: jest.fn() }))
jest.mock('@/modules/selection/SelectionProvider', () => ({
  useSelectionContext: jest.fn()
}))
jest.mock('@/modules/upload/NewItemHighlightProvider', () => ({
  useNewItemHighlightContext: () => ({ addItems: jest.fn() })
}))

const first = {
  _id: 'first',
  name: 'first.txt',
  type: 'file',
  dir_id: 'source'
}
const second = { ...first, _id: 'second', name: 'second.txt' }
const targetFolder = { _id: 'target', name: 'Target' }
const sharingContext = { allLoaded: true }

const View = () => {
  const { clipboardData, moveValidationModal } = useClipboardContext()
  useKeyboardShortcuts({
    client: {},
    canPaste: true,
    sharingContext
  })
  return (
    <>
      <p>Cut: {clipboardData.files.map(file => file.name).join()}</p>
      <p>Asking: {String(moveValidationModal.isVisible)}</p>
    </>
  )
}

const press = (key, ctrlKey = false) =>
  act(async () => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true })
    )
  })

const select = file =>
  useSelectionContext.mockReturnValue({
    selectedItems: [file],
    selectAll: jest.fn(),
    hideSelectionBar: jest.fn(),
    clearSelection: jest.fn(),
    isSelectAll: false
  })

const cut = async file => {
  select(file)
  // The view renders again with the selection
  await press('Escape')
  await press('x', true)
}

const setup = () => {
  render(
    <Provider store={createStore(() => ({}))}>
      <ClipboardProvider>
        <View />
      </ClipboardProvider>
    </Provider>
  )
}

describe('useKeyboardShortcuts with the clipboard', () => {
  beforeEach(() => {
    handlePasteOperation.mockReset()
    useAlert.mockReturnValue({ showAlert: jest.fn() })
    useI18n.mockReturnValue({ t: key => key })
    useDisplayedFolder.mockReturnValue({ displayedFolder: targetFolder })
    useFetchLoadedSharingContext.mockReturnValue(async () => sharingContext)
    select(first)
  })

  it('pastes again after Escape dismissed the confirmation of a paste', async () => {
    handlePasteOperation.mockImplementation(
      (_client, files, _operation, folder, { showMoveValidationModal }) =>
        new Promise((resolve, reject) => {
          showMoveValidationModal(
            'moveOutside',
            files[0],
            folder,
            resolve,
            () => reject(new Error('cancelled'))
          )
        })
    )
    setup()
    await press('x', true)
    await press('v', true)
    expect(screen.getByText('Asking: true')).toBeInTheDocument()

    await press('Escape')
    expect(screen.getByText('Asking: false')).toBeInTheDocument()

    await press('x', true)
    await press('v', true)
    expect(handlePasteOperation).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Asking: true')).toBeInTheDocument()
  })

  it('keeps the files cut while a paste is running', async () => {
    let finishPaste
    handlePasteOperation.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishPaste = () => resolve([{ success: true, file: {} }])
        })
    )
    setup()
    await press('x', true)
    await press('v', true)

    await cut(second)
    expect(screen.getByText('Cut: second.txt')).toBeInTheDocument()
    await act(async () => finishPaste())

    expect(screen.getByText('Cut: second.txt')).toBeInTheDocument()
  })

  it('empties the clipboard once its files are pasted', async () => {
    handlePasteOperation.mockResolvedValue([{ success: true, file: {} }])
    setup()
    await press('x', true)
    await press('v', true)

    expect(screen.getByText('Cut:')).toBeInTheDocument()
  })
})
