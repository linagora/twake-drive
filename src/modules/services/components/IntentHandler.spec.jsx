import { act, render, waitFor } from '@testing-library/react'
import React from 'react'

import logger from 'cozy-logger'

import IntentHandler from './IntentHandler'

import {
  buildContentFolderQuery,
  buildCurrentFolderQuery
} from '@/components/FilePicker/queries'
import { startIntentEarly } from '@/modules/services/startIntent'

jest.mock('./Embeder', () => ({
  __esModule: true,
  default: ({ service }) => (
    <div data-testid="open-service">{service.getData().id}</div>
  )
}))
jest.mock('./Upload', () => ({
  Upload: ({ service }) => (
    <div data-testid="upload-service">{service.getData().name}</div>
  )
}))

const mockClient = { query: jest.fn() }
const mockCreateService = jest.fn()
const mockGetIntent = jest.fn()
const mockRootFolderDefinition = { doctype: 'io.cozy.files' }
const mockRootFolderOptions = {
  as: 'buildContentFolderQuery-io.cozy.files.root-dir',
  fetchPolicy: jest.fn()
}

jest.mock('cozy-client', () => {
  const actual = jest.requireActual('cozy-client')
  return {
    ...actual,
    useClient: () => mockClient
  }
})

jest.mock('cozy-interapp', () =>
  jest.fn().mockImplementation(() => ({
    createService: mockCreateService,
    request: { get: mockGetIntent }
  }))
)

jest.mock('@/components/FilePicker/queries', () => ({
  ...jest.requireActual('@/components/FilePicker/queries'),
  buildContentFolderQuery: jest.fn(),
  buildCurrentFolderQuery: jest.fn()
}))

jest.mock('cozy-logger', () => ({
  error: jest.fn(),
  warn: jest.fn()
}))

jest.mock(
  'cozy-ui-plus/dist/providers/CozyTheme',
  () =>
    ({ children, ignoreItself, type }) => (
      <div
        data-testid="intent-theme"
        data-theme={type}
        data-ignore-itself={ignoreItself}
      >
        {children}
      </div>
    )
)

jest.mock('./Picker', () => () => <div data-testid="picker" />)
jest.mock('./MoveIntent', () => ({
  MoveIntent: () => <div data-testid="move-intent" />
}))

function makeDeferredPromise() {
  let resolvePromise
  const promise = new Promise(resolve => {
    resolvePromise = resolve
  })
  return { promise, resolve: resolvePromise }
}

describe('IntentHandler', () => {
  beforeEach(() => {
    mockGetIntent.mockResolvedValue({
      attributes: { action: 'PICK', type: 'io.cozy.files' }
    })
    buildContentFolderQuery.mockReturnValue({
      definition: () => mockRootFolderDefinition,
      options: mockRootFolderOptions
    })
    buildCurrentFolderQuery.mockReturnValue({
      definition: () => ({ doctype: 'io.cozy.files' }),
      options: {}
    })
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it.each(['light', 'dark'])(
    'forces the %s theme while the picker initializes',
    async theme => {
      mockGetIntent.mockResolvedValue({
        attributes: {
          action: 'PICK',
          type: 'io.cozy.files',
          data: { theme: { type: theme } }
        }
      })
      mockCreateService.mockReturnValue(new Promise(() => {}))
      mockClient.query.mockReturnValue(new Promise(() => {}))

      const { getByTestId, queryByTestId } = render(
        <IntentHandler intentId="intent-id" />
      )

      await waitFor(() =>
        expect(getByTestId('intent-theme')).toHaveAttribute('data-theme', theme)
      )
      expect(getByTestId('intent-theme')).toHaveAttribute(
        'data-ignore-itself',
        'false'
      )
      expect(queryByTestId('picker')).toBe(null)
    }
  )

  it('waits for the final handshake configuration before prefetching the initial folder', async () => {
    const handshake = makeDeferredPromise()
    const rootFolderPrefetch = makeDeferredPromise()
    mockCreateService.mockReturnValue(handshake.promise)
    mockClient.query.mockReturnValue(rootFolderPrefetch.promise)

    const { getByTestId, queryByTestId } = render(
      <IntentHandler intentId="intent-id" />
    )

    expect(mockCreateService).toHaveBeenCalledWith('intent-id', window)
    await act(async () => {})
    expect(buildContentFolderQuery).not.toHaveBeenCalled()
    expect(queryByTestId('picker')).toBe(null)

    const service = {
      getIntent: () => ({
        attributes: { action: 'PICK', type: 'io.cozy.files' }
      })
    }
    await act(async () => {
      handshake.resolve(service)
    })

    expect(queryByTestId('picker')).toBe(null)
    expect(buildContentFolderQuery).toHaveBeenCalledWith(
      'io.cozy.files.root-dir',
      { attribute: 'name', order: 'asc' }
    )
    expect(buildCurrentFolderQuery).toHaveBeenCalledWith(
      'io.cozy.files.root-dir'
    )

    rootFolderPrefetch.resolve({ data: [] })

    await waitFor(() => expect(getByTestId('picker')).toBeInTheDocument())
    // the content of the folder and the folder
    expect(mockClient.query).toHaveBeenCalledTimes(2)
  })

  it('shows the picker when the root folder prefetch fails', async () => {
    mockClient.query.mockRejectedValue(new Error('prefetch failed'))
    mockCreateService.mockResolvedValue({
      getIntent: () => ({
        attributes: { action: 'PICK', type: 'io.cozy.files' }
      })
    })

    const { getByTestId } = render(<IntentHandler intentId="intent-id" />)

    await waitFor(() => expect(getByTestId('picker')).toBeInTheDocument())
  })

  it('shows the picker when a restricted starting folder prefetch fails', async () => {
    mockClient.fetchQueryAndGetFromState = jest.fn().mockResolvedValue({
      data: {
        _id: 'folder-1',
        _type: 'io.cozy.files',
        name: 'Folder',
        type: 'directory'
      }
    })
    mockClient.query.mockRejectedValue(new Error('prefetch failed'))
    mockCreateService.mockResolvedValue({
      getIntent: () => ({
        attributes: {
          action: 'PICK',
          type: 'io.cozy.files',
          data: {
            defaultDirId: 'folder-1',
            restrictToDefaultDir: true,
            tabs: ['drive']
          }
        }
      }),
      getData: () => ({}),
      throw: jest.fn()
    })

    const { getByTestId } = render(<IntentHandler intentId="intent-id" />)

    await waitFor(() => expect(getByTestId('picker')).toBeInTheDocument())
  })

  it('routes UPLOAD files to its service component without picker initialization', async () => {
    const intent = { attributes: { action: 'UPLOAD', type: 'io.cozy.files' } }
    mockGetIntent.mockResolvedValue(intent)
    mockCreateService.mockResolvedValue({
      getIntent: () => intent,
      getData: () => ({ name: 'upload.bin' })
    })
    const { queryByTestId } = render(<IntentHandler intentId="upload-id" />)
    await waitFor(() =>
      expect(queryByTestId('upload-service')).toHaveTextContent('upload.bin')
    )
    expect(queryByTestId('picker')).toBe(null)
    expect(buildContentFolderQuery).not.toHaveBeenCalled()
  })

  it.each(['intent', 'handshake', 'folder'])(
    'ignores an obsolete %s response after the intent changes',
    async pendingStep => {
      const pending = makeDeferredPromise()
      const oldIntent = {
        attributes: {
          action: 'PICK',
          type: 'io.cozy.files',
          data: { theme: { type: 'dark' } }
        }
      }
      const oldService = { getIntent: () => oldIntent }
      const currentIntent = {
        attributes: { action: 'UPLOAD', type: 'io.cozy.files' }
      }
      mockGetIntent
        .mockReturnValueOnce(
          pendingStep === 'intent'
            ? pending.promise
            : Promise.resolve(oldIntent)
        )
        .mockResolvedValue(currentIntent)
      mockCreateService
        .mockReturnValueOnce(
          pendingStep === 'handshake'
            ? pending.promise
            : Promise.resolve(oldService)
        )
        .mockResolvedValue({
          getIntent: () => currentIntent,
          getData: () => ({ name: 'current-upload.bin' })
        })
      mockClient.query.mockReturnValue(
        pendingStep === 'folder'
          ? pending.promise
          : Promise.resolve({ data: [] })
      )

      const { rerender, queryByTestId } = render(
        <IntentHandler intentId="old-intent" />
      )
      await act(async () => {})
      rerender(<IntentHandler intentId="current-intent" />)
      await waitFor(() =>
        expect(queryByTestId('upload-service')).toHaveTextContent(
          'current-upload.bin'
        )
      )

      await act(async () => {
        pending.resolve(
          pendingStep === 'intent'
            ? oldIntent
            : pendingStep === 'handshake'
              ? oldService
              : { data: [] }
        )
      })

      expect(queryByTestId('upload-service')).toHaveTextContent(
        'current-upload.bin'
      )
      expect(queryByTestId('picker')).toBe(null)
      expect(queryByTestId('intent-theme')).toBe(null)
    }
  )

  it('routes OPEN files to the viewer without picker initialization', async () => {
    const intent = { attributes: { action: 'OPEN', type: 'io.cozy.files' } }
    mockGetIntent.mockResolvedValue(intent)
    mockCreateService.mockResolvedValue({
      getIntent: () => intent,
      getData: () => ({ id: 'file-1' })
    })

    const { queryByTestId } = render(<IntentHandler intentId="open-id" />)

    await waitFor(() =>
      expect(queryByTestId('open-service')).toHaveTextContent('file-1')
    )
    expect(queryByTestId('picker')).toBe(null)
    expect(buildContentFolderQuery).not.toHaveBeenCalled()
  })

  it('does not prefetch the root folder for unrelated intents', async () => {
    const intent = {
      attributes: { action: 'OPEN', type: 'io.cozy.suggestions' }
    }
    const getIntent = jest.fn(() => intent)
    mockGetIntent.mockResolvedValue(intent)
    mockCreateService.mockResolvedValue({ getIntent })

    render(<IntentHandler intentId="intent-id" />)

    await waitFor(() => expect(getIntent).toHaveBeenCalled())
    expect(buildContentFolderQuery).not.toHaveBeenCalled()
    expect(mockClient.query).not.toHaveBeenCalled()
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('takes over the intent the page started early, without a second handshake', async () => {
    const intent = { attributes: { action: 'OPEN', type: 'io.cozy.files' } }
    mockGetIntent.mockResolvedValue(intent)
    mockCreateService.mockResolvedValue({
      getIntent: () => intent,
      getData: () => ({ id: 'file-1' })
    })

    startIntentEarly(mockClient, 'early-id')
    expect(mockCreateService).toHaveBeenCalledTimes(1)
    const { queryByTestId } = render(<IntentHandler intentId="early-id" />)

    await waitFor(() =>
      expect(queryByTestId('open-service')).toHaveTextContent('file-1')
    )
    expect(mockCreateService).toHaveBeenCalledTimes(1)
  })

  it('starts its own intent when the page started another one', async () => {
    const intent = { attributes: { action: 'OPEN', type: 'io.cozy.files' } }
    mockGetIntent.mockResolvedValue(intent)
    mockCreateService.mockResolvedValue({
      getIntent: () => intent,
      getData: () => ({ id: 'file-2' })
    })

    startIntentEarly(mockClient, 'other-id')
    const { queryByTestId } = render(<IntentHandler intentId="open-id" />)

    await waitFor(() =>
      expect(queryByTestId('open-service')).toHaveTextContent('file-2')
    )
    expect(mockCreateService).toHaveBeenCalledTimes(2)
    expect(mockCreateService).toHaveBeenLastCalledWith('open-id', window)
  })
})
