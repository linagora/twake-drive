import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'

import { useClient, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { MoveTo } from './MoveTo'
import { getMoveDestinationDisabledReason } from './helpers'
import { useMoveDestinationPicker } from './hooks/useMoveDestinationPicker'

import { ROOT_DIR_ID } from '@/constants/config'
import { useFolderSort } from '@/hooks/useFolderSort'
import { useBreadcrumbPath } from '@/modules/breadcrumb/hooks/useBreadcrumbPath'
import {
  SelectionProvider,
  useSelectionContext
} from '@/modules/selection/SelectionProvider'
import { useSharedDriveFolder } from '@/modules/shareddrives/hooks/useSharedDriveFolder'
import { useSharedDrives } from '@/modules/shareddrives/hooks/useSharedDrives'
import { useFilteredSharings } from '@/modules/views/Sharings/useFilteredSharings'
import { useSharingsQueryResult } from '@/modules/views/Sharings/useSharingsQueryResult'

jest.mock('@/hooks/useFolderSort', () => ({ useFolderSort: jest.fn() }))
jest.mock('@/modules/views/Drive/useDriveQueries', () => ({
  useDriveQueries: folderId => {
    const { useQuery } = require('cozy-client')
    const folders = useQuery(null, { as: `filePicker-folders-${folderId}` })
    const files = useQuery(null, { as: `filePicker-files-${folderId}` })
    const allResults = [folders, files].map((result, index) => ({
      ...result,
      data: Array.isArray(result.data)
        ? result.data.filter(
            item => item.type === (index === 0 ? 'directory' : 'file')
          )
        : []
    }))
    return {
      allResults,
      isInError: allResults.some(result => result.fetchStatus === 'failed'),
      isLoading: allResults.some(result => result.fetchStatus === 'loading'),
      isPending: allResults.some(result => result.fetchStatus === 'pending')
    }
  }
}))
jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: jest.fn(),
  useQuery: jest.fn()
}))
jest.mock('cozy-sharing', () => ({ useSharingContext: jest.fn() }))
jest.mock('twake-i18n', () => ({
  useI18n: jest.fn(),
  translate: () => Component => props => (
    <Component {...props} t={props.t ?? (key => key)} />
  ),
  withOnlyLocales: () => Component => Component
}))
jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: jest.fn()
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: jest.fn(),
  useBreakpoints: jest.fn()
}))
jest.mock('@/modules/breadcrumb/hooks/useBreadcrumbPath', () => ({
  useBreadcrumbPath: jest.fn()
}))
jest.mock('@/modules/shareddrives/hooks/useSharedDriveFolder', () => ({
  useSharedDriveFolder: jest.fn()
}))
jest.mock('@/modules/shareddrives/hooks/useSharedDrives', () => ({
  useSharedDrives: jest.fn()
}))
jest.mock('@/modules/views/Sharings/useFilteredSharings', () => ({
  useFilteredSharings: jest.fn()
}))
jest.mock('@/modules/views/Sharings/useSharingsQueryResult', () => ({
  ...jest.requireActual('@/modules/views/Sharings/useSharingsQueryResult'),
  useSharingsQueryResult: jest.fn()
}))
jest.mock('@/components/PickerView/PickerViewTable', () => ({
  PickerViewTable: ({
    items,
    isItemDisabled,
    getItemDisabledReason,
    onItemClick,
    onItemNavigate,
    beforeItems
  }) => (
    <div>
      {beforeItems}
      {items.map(item => (
        <div key={item._id}>
          <button
            type="button"
            disabled={isItemDisabled(item)}
            aria-label={
              getItemDisabledReason?.(item)
                ? `${item.name}. ${getItemDisabledReason(item)}`
                : item.name
            }
            onClick={event => onItemClick?.(item, event)}
          >
            {item.name}
          </button>
          {onItemNavigate && (
            <button
              type="button"
              disabled={isItemDisabled(item)}
              onClick={event => onItemNavigate(item, event)}
            >
              Open {item.name}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}))
jest.mock('@/components/FolderPicker/FolderPickerHeader', () => ({
  FolderPickerHeader: () => <div>Move header</div>
}))
jest.mock('cozy-ui/transpiled/react/CozyDialogs', () => ({
  FixedDialog: ({ content, actions, title }) => (
    <div>
      {title}
      {content}
      {actions}
    </div>
  ),
  Dialog: () => null
}))
jest.mock('cozy-ui/transpiled/react/Buttons', () => ({
  __esModule: true,
  default: ({ label, onClick, disabled, className, startIcon }) => (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {startIcon}
      {label}
    </button>
  )
}))
jest.mock('cozy-ui/transpiled/react/styles', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/styles'),
  makeStyles: () => () => ({ paper: '' })
}))

const currentFolder = {
  _id: 'source-folder',
  _type: 'io.cozy.files',
  type: 'directory',
  name: 'Source folder',
  path: '/Source folder'
}
const destinationFolder = {
  _id: 'child-folder',
  _type: 'io.cozy.files',
  type: 'directory',
  name: 'Child folder',
  path: '/Source folder/Child folder'
}
let contentItems
let clientCreate
let clientQuery

function getFolder(folderId) {
  if (folderId === currentFolder._id) return currentFolder
  if (folderId === destinationFolder._id) return destinationFolder
  if (folderId === ROOT_DIR_ID) {
    return {
      _id: ROOT_DIR_ID,
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'My Drive',
      path: '/'
    }
  }
  return null
}

function DriveSelection() {
  const { selectedItems, setSelectedItems } = useSelectionContext()

  return (
    <>
      <button
        type="button"
        onClick={() => setSelectedItems({ file: destinationFolder })}
      >
        Select in Drive
      </button>
      <span data-testid="drive-selection-count">{selectedItems.length}</span>
    </>
  )
}

function InlineDestinationPicker(props) {
  const { content, actions } = useMoveDestinationPicker(props)
  return (
    <>
      {content}
      {actions}
    </>
  )
}

let PickerComponent

function setup(props = {}) {
  return render(
    <SelectionProvider clearOnLocationChange={false}>
      <DriveSelection />
      <PickerComponent
        currentFolder={currentFolder}
        entries={[{ _id: 'file-id', dir_id: 'source-folder', name: 'File' }]}
        onConfirm={jest.fn()}
        onClose={jest.fn()}
        {...props}
      />
    </SelectionProvider>
  )
}

describe.each([
  ['MoveTo dialog', MoveTo],
  ['inline destination picker', InlineDestinationPicker]
])('%s', (_name, Component) => {
  beforeEach(() => {
    PickerComponent = Component
  })
  it('detects descendants by path segments instead of string prefixes', () => {
    const source = {
      _id: 'source',
      type: 'directory',
      path: '/Photos/2025'
    }

    expect(
      getMoveDestinationDisabledReason(
        { _id: 'child', type: 'directory', path: '/Photos/2025/January' },
        [source],
        () => true
      )
    ).toBe('Move.destinationDescendant')
    expect(
      getMoveDestinationDisabledReason(
        { _id: 'sibling', type: 'directory', path: '/Photos/20250' },
        [source],
        () => true
      )
    ).toBe(null)
    expect(
      getMoveDestinationDisabledReason(
        { _id: 'other-sibling', type: 'directory', path: '/Photos-archive' },
        [source],
        () => true
      )
    ).toBe(null)
    expect(
      getMoveDestinationDisabledReason(
        { type: 'directory', path: '/Photos/2025' },
        [{ type: 'directory', path: '/Photos/2025' }],
        () => true
      )
    ).toBe('Move.destinationSource')
    expect(
      getMoveDestinationDisabledReason(
        {
          _id: 'child',
          type: 'directory',
          dir_id: 'source',
          path: '/StalePath'
        },
        [source],
        () => true
      )
    ).toBe('Move.destinationDescendant')
    expect(
      getMoveDestinationDisabledReason(
        {
          _id: 'local-child',
          type: 'directory',
          path: '/Documents/2024'
        },
        [
          {
            _id: 'shared-source',
            type: 'directory',
            driveId: 'shared-drive',
            path: '/Documents'
          }
        ],
        () => true
      )
    ).toBe(null)
    expect(
      getMoveDestinationDisabledReason(
        {
          _id: 'shared-child',
          type: 'directory',
          driveId: 'shared-drive',
          path: '/Documents/2024'
        },
        [
          {
            _id: 'shared-source',
            type: 'directory',
            driveId: 'shared-drive',
            path: '/Documents'
          }
        ],
        () => true
      )
    ).toBe('Move.destinationDescendant')
  })
  beforeEach(() => {
    useFolderSort.mockReturnValue([{ attribute: 'name', order: 'asc' }])
    useI18n.mockReturnValue({ t: key => key })
    clientQuery = jest.fn((_definition, options) => {
      const folderId = options.as.replace('move-confirm-', '')
      return Promise.resolve({ data: getFolder(folderId) })
    })
    clientCreate = jest.fn()
    useClient.mockReturnValue({ query: clientQuery, create: clientCreate })
    useAlert.mockReturnValue({ showAlert: jest.fn() })
    contentItems = [destinationFolder]
    useSharingContext.mockReturnValue({
      allLoaded: true,
      byDocId: {},
      isOwner: () => false,
      hasWriteAccess: jest.fn(() => true)
    })
    useSharingsQueryResult.mockReturnValue({
      data: [],
      fetchStatus: 'loaded'
    })
    useFilteredSharings.mockReturnValue({
      filteredResult: { data: [], fetchStatus: 'loaded', lastFetch: 1 },
      sharedDrivesLoaded: true,
      sharedDrivesError: null
    })
    useSharedDriveFolder.mockReturnValue({
      sharedDriveResult: { included: [] },
      fetchStatus: 'loaded',
      hasMore: false,
      fetchMore: null
    })
    useBreakpoints.mockReturnValue({ isMobile: false })
    require('cozy-ui/transpiled/react/providers/Breakpoints').default.mockReturnValue(
      { isMobile: false }
    )
    useBreadcrumbPath.mockImplementation(({ currentFolderId }) => {
      if (currentFolderId === destinationFolder._id) {
        return [
          { id: ROOT_DIR_ID, name: 'My Drive' },
          { id: currentFolder._id, name: currentFolder.name },
          { id: destinationFolder._id, name: destinationFolder.name }
        ]
      }
      return [
        { id: ROOT_DIR_ID, name: 'My Drive' },
        ...(currentFolderId === ROOT_DIR_ID
          ? []
          : [{ id: currentFolderId, name: getFolder(currentFolderId)?.name }])
      ]
    })
    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        const folderId = options.as.replace(
          /^(filePicker-folders-|buildContentFolderQuery-)/,
          ''
        )
        return {
          data: folderId === currentFolder._id ? contentItems : [],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      const folderId = options.as.split('/').at(-1)
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })
  })

  afterEach(() => jest.clearAllMocks())

  it('shows Drive and Sharing as move destination sections', () => {
    setup()

    expect(
      screen.getByRole('tab', { name: 'Nav.item_drive' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('tab', { name: 'Nav.item_sharings' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Nav.item_recent' })).toBe(null)
  })

  it('keeps the move action disabled until permissions are loaded', () => {
    contentItems = [
      {
        _id: 'available-folder',
        _type: 'io.cozy.files',
        type: 'directory',
        name: 'Available folder',
        path: '/Available folder'
      }
    ]
    useSharingContext.mockReturnValue({
      allLoaded: false,
      byDocId: {},
      isOwner: () => false,
      hasWriteAccess: jest.fn(() => true)
    })

    setup({
      entries: [{ _id: 'file-id', dir_id: 'other-folder', name: 'File' }]
    })

    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Move.addFolder' })).toBe(null)
    expect(
      screen.getByRole('button', {
        name: 'Available folder. Move.permissionsLoading'
      })
    ).toBeDisabled()
  })

  it('shows a move-in-progress reason while the move is busy', () => {
    setup({ isBusy: true })

    expect(
      screen.getByRole('button', { name: 'Child folder. Move.moveInProgress' })
    ).toBeDisabled()
  })

  it('keeps read-only destinations visible and disabled', () => {
    useSharingContext.mockReturnValue({
      allLoaded: true,
      byDocId: {},
      isOwner: () => false,
      hasWriteAccess: jest.fn(() => false)
    })

    setup()

    expect(
      screen.getByRole('button', {
        name: 'Child folder. Move.destinationReadOnly'
      })
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Move.addFolder' })).toBe(null)
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
  })

  it('keeps received shared folders visible for MoveTo validation', () => {
    const receivedFolder = {
      _id: 'received-folder',
      type: 'directory',
      name: 'Received folder',
      dir_id: 'source-folder',
      relationships: {
        referenced_by: {
          data: [{ type: 'io.cozy.sharings', id: 'sharing-id' }]
        }
      }
    }
    const hasWriteAccess = jest.fn(() => false)
    useSharingContext.mockReturnValue({
      allLoaded: true,
      byDocId: { 'received-folder': {} },
      isOwner: () => false,
      hasWriteAccess
    })
    useFilteredSharings.mockReturnValue({
      filteredResult: {
        data: [receivedFolder],
        fetchStatus: 'loaded',
        lastFetch: 1
      },
      sharedDrivesLoaded: true,
      sharedDrivesError: null
    })

    setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Nav.item_sharings' }))

    expect(
      screen.getByRole('button', {
        name: 'Received folder. Move.destinationReadOnly'
      })
    ).toBeDisabled()
    expect(hasWriteAccess).toHaveBeenCalledWith('received-folder', undefined)
  })

  describe('with the drives of the stack', () => {
    const makeDrive = ({ id, title, ...attributes }) => ({
      id,
      rules: [{ title, values: [`${id}-root`] }],
      ...attributes
    })

    beforeEach(() => {
      flag.mockImplementation(name => name === 'drive.shared-drive.enabled')
      useFilteredSharings.mockImplementation(
        jest.requireActual('@/modules/views/Sharings/useFilteredSharings')
          .useFilteredSharings
      )
      useSharedDrives.mockReturnValue({
        isLoaded: true,
        error: null,
        sharedDrives: [
          makeDrive({
            id: 'org',
            title: 'Organization drive',
            org_drive: true
          }),
          makeDrive({
            id: 'read-only',
            title: 'Read-only organization drive',
            org_drive: true
          }),
          makeDrive({ id: 'owned', title: 'Owned drive', owner: true }),
          makeDrive({
            id: 'owned-org',
            title: 'Owned organization drive',
            org_drive: true,
            owner: true
          })
        ]
      })
      useSharingContext.mockReturnValue({
        allLoaded: true,
        byDocId: {},
        getRecipients: () => [],
        isOwner: () => false,
        hasWriteAccess: (_id, driveId) => driveId !== 'read-only'
      })
      useSharedDriveFolder.mockImplementation(({ driveId }) => ({
        sharedDriveResult: {
          included:
            driveId === 'org'
              ? [
                  {
                    _id: 'inside',
                    _type: 'io.cozy.files',
                    type: 'directory',
                    name: 'Folder of the organization',
                    driveId
                  }
                ]
              : []
        },
        fetchStatus: 'loaded',
        hasMore: false,
        fetchMore: null
      }))
    })

    afterEach(() => flag.mockReset())

    it('opens an organization drive, disables a read-only one and hides the drives the user owns', () => {
      setup()
      fireEvent.click(screen.getByRole('tab', { name: 'Nav.item_sharings' }))

      expect(
        screen.getByRole('button', {
          name: 'Read-only organization drive. Move.destinationReadOnly'
        })
      ).toBeDisabled()
      expect(screen.queryByRole('button', { name: 'Owned drive' })).toBe(null)
      expect(
        screen.queryByRole('button', { name: 'Owned organization drive' })
      ).toBe(null)

      fireEvent.click(
        screen.getByRole('button', { name: 'Organization drive' })
      )
      expect(
        screen.getByRole('button', { name: 'Folder of the organization' })
      ).toBeEnabled()
    })
  })

  it('creates and confirms a destination inside a received federated folder', async () => {
    const receivedRoot = {
      _id: 'received-root',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Received folder',
      path: '/Drives/Received folder',
      driveId: 'sharing-id',
      orgDrive: false,
      driveOwner: false
    }
    const receivedChild = {
      _id: 'received-child',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Received child',
      path: '/Drives/Received folder/Received child',
      dir_id: receivedRoot._id
    }
    const createdFolder = {
      _id: 'created-folder',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Created folder',
      dir_id: receivedRoot._id
    }
    const onConfirm = jest.fn()
    const hasWriteAccess = jest.fn(() => true)

    useSharingContext.mockReturnValue({
      allLoaded: true,
      byDocId: {},
      isOwner: () => false,
      hasWriteAccess
    })
    useFilteredSharings.mockReturnValue({
      filteredResult: {
        data: [receivedRoot],
        fetchStatus: 'loaded',
        lastFetch: 1
      },
      sharedDrivesLoaded: true,
      sharedDrivesError: null
    })
    useSharedDriveFolder.mockImplementation(({ folderId }) => ({
      sharedDriveResult: {
        included: folderId === receivedRoot._id ? [receivedChild] : []
      },
      fetchStatus: 'loaded',
      hasMore: false,
      fetchMore: null
    }))
    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        return { data: contentItems, fetchStatus: 'loaded', hasMore: false }
      }

      const folderId = options.as.split('/').at(-1)
      if (folderId === receivedRoot._id) {
        return { data: receivedRoot, fetchStatus: 'loaded' }
      }
      if (folderId === receivedChild._id) {
        return { data: receivedChild, fetchStatus: 'loaded' }
      }
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })
    clientCreate.mockResolvedValue({ data: createdFolder })
    clientQuery.mockResolvedValue({ data: receivedChild })

    setup({ onConfirm })

    fireEvent.click(screen.getByRole('tab', { name: 'Nav.item_sharings' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Received folder' })
    )

    fireEvent.click(screen.getByRole('button', { name: 'Move.addFolder' }))
    const input = screen.getByRole('textbox', { name: 'Move.folderName' })
    fireEvent.change(input, { target: { value: 'Created folder' } })
    fireEvent.keyDown(input, { keyCode: 13 })

    expect(clientCreate).toHaveBeenCalledWith(
      'io.cozy.files',
      {
        type: 'directory',
        name: 'Created folder',
        dirId: receivedRoot._id
      },
      null,
      { driveId: 'sharing-id', forceLink: 'stack' }
    )
    expect(
      await screen.findByRole('button', { name: 'Created folder' })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Received child' }))
    expect(hasWriteAccess).toHaveBeenCalledWith(receivedChild._id, 'sharing-id')
    const moveButton = screen.getByRole('button', { name: 'Move.action' })
    await waitFor(() => expect(moveButton).toBeEnabled())
    fireEvent.click(moveButton)

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({
        ...receivedChild,
        driveId: 'sharing-id'
      })
    })
  })

  it('creates a folder inline, keeps it sorted and does not navigate', async () => {
    contentItems = [
      {
        _id: 'alpha',
        type: 'directory',
        name: 'Alpha',
        dir_id: 'source-folder'
      },
      {
        _id: 'charlie',
        type: 'directory',
        name: 'Charlie',
        dir_id: 'source-folder'
      }
    ]
    const createdFolder = {
      _id: 'bravo',
      type: 'directory',
      name: 'Bravo',
      dir_id: 'source-folder'
    }
    let resolveCreate
    const createPromise = new Promise(resolve => {
      resolveCreate = resolve
    })
    clientCreate.mockImplementation(async () => {
      await createPromise
      return { data: createdFolder }
    })
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Move.addFolder' }))
    const input = screen.getByRole('textbox', { name: 'Move.folderName' })
    fireEvent.change(input, { target: { value: 'Bravo' } })
    fireEvent.keyDown(input, { keyCode: 13 })

    expect(input).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move.cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
    expect(
      screen.getByRole('button', {
        name: 'Alpha. Move.folderCreationInProgress'
      })
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Open Alpha' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'My Drive' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'My Drive' }))
    expect(screen.getByTestId('file-picker-breadcrumb')).toHaveTextContent(
      'Source folder'
    )

    resolveCreate()
    await waitFor(() => {
      expect(screen.queryByTestId('folder-picker-add-folder-item')).toBe(null)
    })

    const alpha = screen.getByRole('button', { name: 'Alpha' })
    const bravo = screen.getByRole('button', { name: 'Bravo' })
    const charlie = screen.getByRole('button', { name: 'Charlie' })
    expect(alpha.compareDocumentPosition(bravo)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(bravo.compareDocumentPosition(charlie)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
  })

  it('names the conflicting folder only for a 409 response', async () => {
    const t = jest.fn(key => key)
    useI18n.mockReturnValue({ t })
    clientCreate.mockRejectedValue({ response: { status: 409 } })
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Move.addFolder' }))
    const input = screen.getByRole('textbox', { name: 'Move.folderName' })
    fireEvent.change(input, { target: { value: destinationFolder.name } })
    fireEvent.keyDown(input, { keyCode: 13 })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'alert.folder_name'
    )
    expect(t).toHaveBeenCalledWith('alert.folder_name', {
      folderName: destinationFolder.name
    })

    clientCreate.mockRejectedValue({ response: { status: 500 } })
    fireEvent.change(input, { target: { value: 'Another name' } })
    fireEvent.keyDown(input, { keyCode: 13 })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Move.folderCreationError'
    )
  })

  it('keeps the folder name and focus after a creation error', async () => {
    let rejectCreate
    const createPromise = new Promise((resolve, reject) => {
      rejectCreate = reject
    })
    clientCreate.mockImplementation(async () => {
      await createPromise
    })
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Move.addFolder' }))
    const input = screen.getByRole('textbox', { name: 'Move.folderName' })
    expect(screen.queryByRole('alert')).toBe(null)
    fireEvent.change(input, { target: { value: 'Broken' } })
    fireEvent.keyDown(input, { keyCode: 13 })
    rejectCreate(new Error('conflict'))

    const error = await screen.findByRole('alert')
    await waitFor(() => expect(input).toHaveFocus())
    expect(error).toHaveTextContent('Move.folderCreationError')
    expect(input).toHaveValue('Broken')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby')

    fireEvent.change(input, { target: { value: 'Fixed' } })
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByRole('alert')).toBe(null)
  })

  it('keeps the destination locked and the Move action available after a partial success', () => {
    setup({
      currentFolder: destinationFolder,
      entries: [{ _id: 'file-id', dir_id: 'other-folder', name: 'File' }],
      isDestinationLocked: true
    })

    expect(screen.getByRole('button', { name: 'My Drive' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Move.addFolder' })
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move.cancel' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeEnabled()
  })

  it('opens a folder with one click and confirms that destination separately', async () => {
    const onConfirm = jest.fn()
    setup({ onConfirm })

    const moveButton = screen.getByRole('button', { name: 'Move.action' })
    expect(moveButton).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))

    expect(screen.getByTestId('file-picker-breadcrumb')).toHaveTextContent(
      'Child folder'
    )
    expect(screen.queryByRole('button', { name: 'Child folder' })).toBe(null)
    expect(onConfirm).not.toHaveBeenCalled()

    expect(moveButton).toBeEnabled()
    fireEvent.click(moveButton)
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(destinationFolder)
    })
  })

  it('does not clear the Drive selection while navigating', () => {
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Select in Drive' }))
    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))

    expect(screen.getByTestId('drive-selection-count')).toHaveTextContent('1')
  })

  it('uses the current folder after breadcrumb navigation', async () => {
    const onConfirm = jest.fn()
    setup({
      currentFolder: destinationFolder,
      entries: [{ _id: 'file-id', dir_id: 'child-folder', name: 'File' }],
      onConfirm
    })

    const moveButton = screen.getByRole('button', { name: 'Move.action' })
    fireEvent.click(screen.getByRole('button', { name: 'My Drive' }))

    expect(moveButton).toBeEnabled()
    fireEvent.click(moveButton)
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ _id: ROOT_DIR_ID, path: '/' })
      )
    })
  })

  it('shows an error and keeps the action disabled when the destination cannot be loaded', () => {
    const onConfirm = jest.fn()
    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        const folderId = options.as.replace(
          /^(filePicker-folders-|buildContentFolderQuery-)/,
          ''
        )
        return {
          data: folderId === currentFolder._id ? [destinationFolder] : [],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      const folderId = options.as.split('/').at(-1)
      if (folderId === destinationFolder._id) {
        return { data: undefined, fetchStatus: 'failed' }
      }
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })

    setup({ onConfirm })

    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))

    expect(screen.getByTestId('file-picker-error')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it.each(['loading', 'failed'])(
    'invalidates a loaded destination while the next folder is %s',
    status => {
      const onConfirm = jest.fn()
      let rootStatus = 'loaded'
      useQuery.mockImplementation((_definition, options) => {
        if (
          options.as.startsWith('filePicker-folders-') ||
          options.as.startsWith('buildContentFolderQuery-')
        ) {
          const folderId = options.as.replace(
            /^(filePicker-folders-|buildContentFolderQuery-)/,
            ''
          )
          return {
            data:
              folderId === currentFolder._id || folderId === ROOT_DIR_ID
                ? [destinationFolder]
                : [],
            fetchStatus: 'loaded',
            hasMore: false
          }
        }

        const folderId = options.as.split('/').at(-1)
        if (folderId === ROOT_DIR_ID && rootStatus !== 'loaded') {
          return { data: destinationFolder, fetchStatus: rootStatus }
        }
        return { data: getFolder(folderId), fetchStatus: 'loaded' }
      })

      setup({ onConfirm })
      fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))
      expect(screen.getByRole('button', { name: 'Move.action' })).toBeEnabled()

      rootStatus = status
      fireEvent.click(screen.getByRole('button', { name: 'My Drive' }))

      expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
      expect(onConfirm).not.toHaveBeenCalled()
    }
  )

  it('hides Nextcloud destinations', () => {
    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        return {
          data: [
            destinationFolder,
            {
              _id: 'nextcloud-folder',
              name: 'Nextcloud folder',
              type: 'directory',
              cozyMetadata: { createdByApp: 'nextcloud' }
            }
          ],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      const folderId = options.as.split('/').at(-1)
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })

    setup()

    expect(
      screen.getByRole('button', { name: 'Child folder' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nextcloud folder' })).toBe(
      null
    )
  })

  it('reloads and rechecks the destination when confirming', async () => {
    const onConfirm = jest.fn()
    clientQuery.mockRejectedValue(new Error('offline'))
    setup({
      currentFolder: destinationFolder,
      entries: [{ _id: 'file-id', dir_id: 'other-folder', name: 'File' }],
      onConfirm
    })

    fireEvent.click(screen.getByRole('button', { name: 'Move.action' }))

    await waitFor(() => {
      expect(screen.getByTestId('file-picker-error')).toBeInTheDocument()
    })
    expect(clientQuery).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        as: 'move-confirm-child-folder',
        fetchPolicy: expect.any(Function)
      })
    )
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Move.cancel' })).toBeEnabled()
  })

  it('rechecks the destination policy before confirmation', () => {
    const onConfirm = jest.fn()
    let invalidDestination = false
    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        const folderId = options.as.replace(
          /^(filePicker-folders-|buildContentFolderQuery-)/,
          ''
        )
        return {
          data:
            folderId === currentFolder._id || folderId === ROOT_DIR_ID
              ? [destinationFolder]
              : [],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      const folderId = options.as.split('/').at(-1)
      if (folderId === destinationFolder._id && invalidDestination) {
        return {
          data: {
            ...destinationFolder,
            cozyMetadata: { createdByApp: 'nextcloud' }
          },
          fetchStatus: 'loaded'
        }
      }
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })

    setup({ onConfirm })
    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'My Drive' }))
    invalidDestination = true
    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))

    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Move.action' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it.each([
    ['on the folder', { driveId: 'drive-1' }, {}],
    ['from the route', {}, { driveId: 'drive-1' }]
  ])(
    'opens in the folder of a shared drive the entries come from, with the drive given %s',
    (_, folderProps, props) => {
      const driveFolder = {
        _id: 'drive-folder',
        _type: 'io.cozy.files',
        type: 'directory',
        name: 'Drive folder',
        ...folderProps
      }

      setup({
        currentFolder: driveFolder,
        entries: [
          {
            _id: 'file-id',
            dir_id: 'drive-folder',
            driveId: 'drive-1',
            name: 'File'
          }
        ],
        ...props
      })

      expect(
        screen.getByRole('tab', { name: 'Nav.item_sharings' })
      ).toHaveAttribute('aria-selected', 'true')
      expect(useSharedDriveFolder).toHaveBeenCalledWith({
        driveId: 'drive-1',
        folderId: 'drive-folder'
      })
      expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
    }
  )

  it('opens My Drive root when source entries have different parents', () => {
    setup({
      entries: [
        { _id: 'file-1', dir_id: 'source-folder', name: 'File 1' },
        { _id: 'file-2', dir_id: 'other-folder', name: 'File 2' }
      ]
    })

    expect(screen.getByTestId('file-picker-breadcrumb')).toHaveTextContent(
      'My Drive'
    )
    expect(screen.getByRole('button', { name: 'Move.action' })).toBeEnabled()
  })

  it('disables the action when entries have no location metadata', () => {
    setup({ entries: [{ _id: 'file-id', name: 'File' }] })

    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
  })

  it('disables the action when navigating back to the initial folder', () => {
    setup()

    const moveButton = screen.getByRole('button', { name: 'Move.action' })
    expect(moveButton).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Child folder' }))
    expect(moveButton).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Source folder' }))
    expect(moveButton).toBeDisabled()
  })

  it('does not confirm the root when every source is already in the root', () => {
    setup({
      currentFolder: {
        _id: ROOT_DIR_ID,
        _type: 'io.cozy.files',
        type: 'directory',
        name: 'My Drive',
        path: '/'
      },
      entries: [{ _id: 'file-id', dir_id: ROOT_DIR_ID, name: 'File' }]
    })

    expect(screen.getByRole('button', { name: 'Move.action' })).toBeDisabled()
  })

  it('shows the folders being moved but disables them as destinations', () => {
    const folderToMove = {
      _id: 'folder-to-move',
      _type: 'io.cozy.files',
      type: 'directory',
      name: 'Folder to move',
      path: '/Source folder/Folder to move'
    }

    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        return {
          data: [destinationFolder, folderToMove],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      const folderId = options.as.split('/').at(-1)
      if (folderId === folderToMove._id) {
        return { data: folderToMove, fetchStatus: 'loaded' }
      }
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })

    setup({
      entries: [folderToMove]
    })

    expect(
      screen.getByRole('button', { name: 'Child folder' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'Folder to move. Move.destinationSource'
      })
    ).toBeDisabled()
  })

  it('shows folders before disabled files while preserving order within each group', () => {
    useFolderSort.mockReturnValue([{ attribute: 'name', order: 'desc' }])
    const fileItem = {
      _id: 'context-file',
      _type: 'io.cozy.files',
      type: 'file',
      name: 'notes.pdf',
      dir_id: currentFolder._id
    }
    const movedEntry = {
      _id: 'entry-to-move',
      _type: 'io.cozy.files',
      type: 'file',
      name: 'file-to-move.pdf',
      dir_id: currentFolder._id
    }

    useQuery.mockImplementation((_definition, options) => {
      if (
        options.as.startsWith('filePicker-folders-') ||
        options.as.startsWith('buildContentFolderQuery-')
      ) {
        return {
          data: [
            destinationFolder,
            { ...destinationFolder, _id: 'other-folder', name: 'Other folder' }
          ],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }

      if (options.as.startsWith('filePicker-files-')) {
        return {
          data: [
            fileItem,
            { ...fileItem, _id: 'other-file', name: 'other.pdf' }
          ],
          fetchStatus: 'loaded',
          hasMore: false
        }
      }
      const folderId = options.as.split('/').at(-1)
      return { data: getFolder(folderId), fetchStatus: 'loaded' }
    })

    setup({
      entries: [movedEntry]
    })

    const folderButton = screen.getByRole('button', { name: 'Child folder' })
    const fileButton = screen.getByRole('button', { name: 'notes.pdf' })

    const browser = screen.getByTestId('move-to-browser')
    const names = Array.from(browser.querySelectorAll('button'))
      .map(button => button.textContent)
      .filter(name =>
        ['Child folder', 'Other folder', 'notes.pdf', 'other.pdf'].includes(
          name
        )
      )
    expect(names).toEqual([
      'Other folder',
      'Child folder',
      'other.pdf',
      'notes.pdf'
    ])
    expect(folderButton).toBeInTheDocument()
    expect(folderButton).not.toBeDisabled()
    expect(fileButton).toBeInTheDocument()
    expect(fileButton).toBeDisabled()

    fireEvent.click(fileButton)
    expect(clientQuery).not.toHaveBeenCalled()
  })
})
