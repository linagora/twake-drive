import { renderHook, act, waitFor } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'

import usePublicFilesQuery from './usePublicFilesQuery'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

describe('usePublicFilesQuery', () => {
  const mockClient = createMockClient({})
  const statByIdMock = jest.fn()

  const mockFolderId = 'folder-id-1'
  const mockData = [generateFile({ i: 1 }), generateFile({ i: 2 })]

  mockClient.collection = () => ({
    statById: statByIdMock
  })

  const setup = () => {
    const wrapper = ({ children }) => (
      <AppLike client={mockClient}>{children}</AppLike>
    )

    return renderHook(() => usePublicFilesQuery(mockFolderId), {
      wrapper
    })
  }

  it('makes data available', async () => {
    statByIdMock.mockResolvedValue({
      included: mockData,
      links: {}
    })
    const { result } = setup()

    expect(result.current.data).toEqual([])
    expect(result.current.fetchStatus).toEqual('loading')
    expect(result.current.hasMore).toBe(false)

    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))

    expect(result.current.data).toEqual(mockData)
  })

  it('works even without included files', async () => {
    statByIdMock.mockResolvedValue({
      links: {}
    })
    const { result } = setup()

    expect(result.current.data).toEqual([])
    expect(result.current.fetchStatus).toEqual('loading')
    expect(result.current.hasMore).toBe(false)

    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))

    expect(result.current.data).toEqual([])
  })

  it('paginate results', async () => {
    const nextPageData = [generateFile({ i: 3 }), generateFile({ i: 4 })]
    const cursor = '123abc'
    statByIdMock.mockResolvedValueOnce({
      included: mockData,
      links: {
        next: `/relative/link?page[cursor]=${cursor}&cursor=no&other=alsono`
      }
    })
    const { result } = setup()

    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))

    expect(result.current.data).toEqual(mockData)
    expect(result.current.hasMore).toEqual(true)

    statByIdMock.mockResolvedValueOnce({
      included: nextPageData,
      links: {}
    })

    await act(() => result.current.fetchMore())

    expect(statByIdMock).toHaveBeenCalledWith(mockFolderId, {
      'page[cursor]': cursor
    })
    expect(result.current.fetchStatus).toEqual('loaded')
    expect(result.current.data).toEqual(mockData.concat(nextPageData))
    expect(result.current.hasMore).toEqual(false)
  })

  it('refetches the initial data', async () => {
    statByIdMock.mockResolvedValue({
      included: mockData,
      links: {
        next: `/relative/link?page[cursor]=some-cursor&cursor=no&other=alsono`
      }
    })
    const { result } = setup()

    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))

    expect(result.current.data).toEqual(mockData)
    expect(result.current.hasMore).toEqual(true)

    act(() => result.current.forceRefetch())

    expect(result.current.fetchStatus).toEqual('loading')

    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))
    expect(statByIdMock).toHaveBeenCalledWith(mockFolderId, {
      'page[cursor]': undefined
    })
    expect(result.current.fetchStatus).toEqual('loaded')
    expect(result.current.data).toEqual(mockData)
    expect(result.current.hasMore).toEqual(true)
  })

  // Intent: linagora/twake-drive#4433, the folder views only show their error
  // state for the 'failed' status
  it('reports a failed first load as failed', async () => {
    statByIdMock.mockRejectedValue(new Error('403 Forbidden'))
    const { result } = setup()

    await waitFor(() => expect(result.current.fetchStatus).toEqual('failed'))
  })

  // Intent: linagora/twake-drive#4433, a failed next page must not replace the
  // listed files with an error state
  it('keeps the listed files when the next page fails', async () => {
    statByIdMock.mockResolvedValueOnce({
      included: mockData,
      links: { next: '/files/folder-id-1?page[cursor]=next-page' }
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.fetchStatus).toEqual('loaded'))

    statByIdMock.mockRejectedValueOnce(new Error('502 Bad Gateway'))
    await act(() => result.current.fetchMore())

    expect(result.current.fetchStatus).toEqual('error')
    expect(result.current.data).toEqual(mockData)
  })
})
