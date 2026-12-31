import { act, renderHook, waitFor } from '@testing-library/react'

import { useClient } from 'cozy-client'
import { useDataProxy } from 'cozy-dataproxy-lib'

import useDataProxyRecents from './useRecentFiles'
import { useSettingsFolderIds } from './useSettingsFolderIds'

import logger from '@/lib/logger'
import { buildRecentQuery } from '@/queries'

jest.mock('cozy-client', () => ({
  useClient: jest.fn()
}))

jest.mock('cozy-dataproxy-lib', () => ({
  useDataProxy: jest.fn()
}))

jest.mock('cozy-flags', () => ({
  __esModule: true,
  default: name => name === 'home.wallpaper-personalization.enabled'
}))

jest.mock('./useSettingsFolderIds', () => ({ useSettingsFolderIds: jest.fn() }))

jest.mock('@/lib/logger', () => ({
  warn: jest.fn(),
  error: jest.fn()
}))

jest.mock('@/queries', () => ({
  buildRecentQuery: jest.fn()
}))

const mockUseClient = useClient
const mockUseDataProxy = useDataProxy
const mockBuildRecentQuery = buildRecentQuery

describe('useDataProxyRecents', () => {
  let mockClient

  beforeEach(() => {
    jest.clearAllMocks()
    useSettingsFolderIds.mockReturnValue({ folderIds: new Set(), error: null })
    mockClient = {
      fetchQueryAndGetFromState: jest.fn()
    }
    mockUseClient.mockReturnValue(mockClient)
    mockBuildRecentQuery.mockReturnValue({
      definition: jest.fn(() => ({})),
      options: {}
    })
  })

  describe('when dataProxy is available and succeeds', () => {
    it('should return data from dataProxy', async () => {
      const mockData = [
        { id: '1', name: 'file1' },
        { id: '2', name: 'file2' }
      ]
      const mockDataProxy = {
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockResolvedValue(mockData)
      }

      mockUseDataProxy.mockReturnValue(mockDataProxy)

      const { result } = renderHook(() => useDataProxyRecents())

      expect(result.current.fetchStatus).toBe('loading')
      expect(result.current.data).toEqual([])

      await waitFor(() => expect(result.current.fetchStatus).toBe('loaded'))
      expect(result.current.data).toEqual(mockData)
      expect(result.current.error).toBe(null)
      expect(mockDataProxy.recents).toHaveBeenCalledTimes(1)
      expect(mockClient.fetchQueryAndGetFromState).not.toHaveBeenCalled()
      expect(logger.error).not.toHaveBeenCalled()
    })
  })

  it.each(['resolve', 'reject'])(
    'keeps DataProxy recents when an older fallback finishes with %s',
    async outcome => {
      let resolveFallback
      let rejectFallback
      const fallback = new Promise((resolve, reject) => {
        resolveFallback = resolve
        rejectFallback = reject
      })
      mockClient.fetchQueryAndGetFromState.mockReturnValue(fallback)
      mockUseDataProxy.mockReturnValue({ dataProxyServicesAvailable: false })
      const { result, rerender } = renderHook(() => useDataProxyRecents())

      const recents = [{ id: 'shared-file', name: 'shared.txt' }]
      mockUseDataProxy.mockReturnValue({
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockResolvedValue(recents)
      })
      rerender()
      await waitFor(() => expect(result.current.data).toEqual(recents))

      await act(async () => {
        if (outcome === 'resolve') resolveFallback({ data: [] })
        else rejectFallback(new Error('Old fallback failed'))
      })

      expect(result.current.data).toEqual(recents)
      expect(result.current.fetchStatus).toBe('loaded')
      expect(result.current.error).toBe(null)
    }
  )

  describe('when dataProxy throws an error', () => {
    it('should use fallback query when dataProxy fails', async () => {
      const mockError = new Error('DataProxy error')
      const mockDataProxy = {
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockRejectedValue(mockError)
      }
      const fallbackData = [
        { id: '3', name: 'file3' },
        { id: '4', name: 'file4' }
      ]

      mockUseDataProxy.mockReturnValue(mockDataProxy)
      mockClient.fetchQueryAndGetFromState.mockResolvedValue({
        data: fallbackData
      })

      const { result } = renderHook(() => useDataProxyRecents())

      expect(result.current.fetchStatus).toBe('loading')
      expect(result.current.data).toEqual([])

      // Wait for fallback query to complete
      await waitFor(() => expect(result.current.fetchStatus).toBe('loaded'))
      expect(result.current.data).toEqual(fallbackData)
      expect(result.current.error).toBe(null)
      expect(logger.error).toHaveBeenCalledWith(
        'Error fetching recents from dataproxy',
        mockError
      )
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledTimes(1)
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledWith({
        definition: expect.any(Object),
        options: expect.any(Object)
      })
    })

    it('should handle fallback query error', async () => {
      const mockError = new Error('DataProxy error')
      const fallbackError = new Error('Fallback query error')
      const mockDataProxy = {
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockRejectedValue(mockError)
      }

      mockUseDataProxy.mockReturnValue(mockDataProxy)
      mockClient.fetchQueryAndGetFromState.mockRejectedValue(fallbackError)

      const { result } = renderHook(() => useDataProxyRecents())

      // Wait for fallback query error to be processed
      await waitFor(() => expect(result.current.fetchStatus).toBe('error'))
      expect(result.current.error).toEqual(fallbackError)
      expect(logger.error).toHaveBeenCalledWith(
        'Error fetching recents from dataproxy',
        mockError
      )
      expect(logger.warn).toHaveBeenCalledWith(
        'Error fetching recents from fallback query',
        fallbackError
      )
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledTimes(1)
    })
  })

  describe('when dataProxy is not available', () => {
    it('should use fallback query when dataProxy is not available', async () => {
      const mockDataProxy = {
        dataProxyServicesAvailable: false
      }
      const fallbackData = [
        { id: '5', name: 'file5' },
        { id: '6', name: 'file6' }
      ]

      mockUseDataProxy.mockReturnValue(mockDataProxy)
      mockClient.fetchQueryAndGetFromState.mockResolvedValue({
        data: fallbackData
      })

      const { result } = renderHook(() => useDataProxyRecents())

      // When dataProxy is not available, the hook should execute fallback query
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledTimes(1)

      // Wait for fallback query to complete
      await waitFor(() => expect(result.current.fetchStatus).toBe('loaded'))
      expect(result.current.data).toEqual(fallbackData)
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledWith({
        definition: expect.any(Object),
        options: expect.any(Object)
      })
    })

    it('should handle fallback query loading state', async () => {
      const mockDataProxy = {
        dataProxyServicesAvailable: false
      }

      mockUseDataProxy.mockReturnValue(mockDataProxy)
      // Don't resolve the query immediately to test loading state
      mockClient.fetchQueryAndGetFromState.mockImplementation(
        () => new Promise(() => {}) // Never resolves
      )

      const { result } = renderHook(() => useDataProxyRecents())

      expect(result.current.fetchStatus).toBe('loading')
      expect(result.current.data).toEqual([])
      expect(result.current.error).toBe(null)
      expect(mockClient.fetchQueryAndGetFromState).toHaveBeenCalledTimes(1)
    })
  })

  describe('when client is not available', () => {
    it('should set error when client is not available', async () => {
      const mockDataProxy = {
        dataProxyServicesAvailable: false
      }

      mockUseDataProxy.mockReturnValue(mockDataProxy)
      mockUseClient.mockReturnValue(null)

      const { result } = renderHook(() => useDataProxyRecents())

      // Wait for error to be set
      await waitFor(() => {
        expect(result.current.fetchStatus).toBe('error')
      })

      expect(result.current.error).toEqual(new Error('Client not available'))
      expect(result.current.data).toEqual([])
      expect(mockClient.fetchQueryAndGetFromState).not.toHaveBeenCalled()
    })
  })

  describe('when the Drive root hides /Settings', () => {
    const shortcut = { _id: 'shortcut', dir_id: 'settings-home' }
    const document = { _id: 'document', dir_id: 'documents' }

    beforeEach(() => {
      useSettingsFolderIds.mockReturnValue({
        folderIds: new Set(['settings', 'settings-home']),
        error: null
      })
    })

    it('leaves out the files of the Settings folders from the dataproxy', async () => {
      mockUseDataProxy.mockReturnValue({
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockResolvedValue([shortcut, document])
      })

      const { result } = renderHook(() => useDataProxyRecents())

      await waitFor(() => expect(result.current.fetchStatus).toBe('loaded'))
      expect(result.current.data).toEqual([document])
    })

    it('leaves out the files of the Settings folders from the fallback query', async () => {
      mockUseDataProxy.mockReturnValue({ dataProxyServicesAvailable: false })
      mockClient.fetchQueryAndGetFromState.mockResolvedValue({
        data: [shortcut, document]
      })

      const { result } = renderHook(() => useDataProxyRecents())

      await waitFor(() => expect(result.current.fetchStatus).toBe('loaded'))
      expect(result.current.data).toEqual([document])
    })

    it('keeps the rows of the fallback query while the dataproxy loads', async () => {
      mockUseDataProxy.mockReturnValue({ dataProxyServicesAvailable: false })
      mockClient.fetchQueryAndGetFromState.mockResolvedValue({
        data: [document]
      })
      const { result, rerender } = renderHook(() => useDataProxyRecents())
      await waitFor(() => expect(result.current.data).toEqual([document]))

      mockUseDataProxy.mockReturnValue({
        dataProxyServicesAvailable: true,
        recents: () => new Promise(() => {})
      })
      rerender()

      expect(result.current.fetchStatus).toBe('loading')
      expect(result.current.data).toEqual([document])
    })

    it('stays loading, with no file, until the Settings folders are known', async () => {
      useSettingsFolderIds.mockReturnValue({ folderIds: null, error: null })
      mockUseDataProxy.mockReturnValue({
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockResolvedValue([shortcut, document])
      })

      const { result } = renderHook(() => useDataProxyRecents())

      await act(() => Promise.resolve())
      expect(result.current.fetchStatus).toBe('loading')
      expect(result.current.data).toEqual([])
    })

    it('fails, with no file, when the Settings folders cannot be loaded', async () => {
      const error = new Error('boom')
      useSettingsFolderIds.mockReturnValue({ folderIds: null, error })
      mockUseDataProxy.mockReturnValue({
        dataProxyServicesAvailable: true,
        recents: jest.fn().mockResolvedValue([shortcut, document])
      })

      const { result } = renderHook(() => useDataProxyRecents())

      await act(() => Promise.resolve())
      expect(result.current.fetchStatus).toBe('failed')
      expect(result.current.error).toBe(error)
      expect(result.current.data).toEqual([])
    })
  })
})
