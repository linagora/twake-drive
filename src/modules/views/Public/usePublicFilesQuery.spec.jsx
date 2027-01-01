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

  // The folder views only show their error state for the 'failed' status
  it('reports a failed first load as failed', async () => {
    statByIdMock.mockRejectedValue(new Error('403 Forbidden'))
    const { result } = setup()

    await waitFor(() => expect(result.current.fetchStatus).toEqual('failed'))
  })

  // 'failed' would replace the listed files with an error state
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

  describe('when an earlier folder answers last', () => {
    const parentFiles = [generateFile({ i: 5 })]
    const childAnswers = []

    // The parent answers at once, the child folder when the test says so
    const openChildThenParent = async childFirstPage => {
      childAnswers.length = 0
      const later = () =>
        new Promise((resolve, reject) => {
          childAnswers.push({ resolve, reject })
        })
      statByIdMock.mockImplementation(
        (folderId, { 'page[cursor]': cursor }) => {
          if (folderId === 'parent-id') {
            return Promise.resolve({ included: parentFiles, links: {} })
          }
          return !cursor && childFirstPage
            ? Promise.resolve(childFirstPage)
            : later()
        }
      )
      const hook = renderHook(({ id }) => usePublicFilesQuery(id), {
        initialProps: { id: 'child-id' },
        wrapper: ({ children }) => (
          <AppLike client={mockClient}>{children}</AppLike>
        )
      })
      if (childFirstPage) {
        await waitFor(() =>
          expect(hook.result.current.fetchStatus).toEqual('loaded')
        )
        act(() => {
          hook.result.current.fetchMore()
        })
      }
      hook.rerender({ id: 'parent-id' })
      await waitFor(() => expect(hook.result.current.data).toEqual(parentFiles))
      return hook.result
    }

    const firstPage = {
      included: mockData,
      links: { next: '/files/child-id?page[cursor]=next-page' }
    }

    it.each([
      ['first load', null],
      ['next page', firstPage]
    ])('keeps the parent when the %s fails late', async (_, page) => {
      const result = await openChildThenParent(page)

      await act(async () => childAnswers[0].reject(new Error('403 Forbidden')))

      expect(result.current.fetchStatus).toEqual('loaded')
      expect(result.current.data).toEqual(parentFiles)
    })

    it.each([
      ['first load', null],
      ['next page', firstPage]
    ])('keeps the parent when the %s succeeds late', async (_, page) => {
      const result = await openChildThenParent(page)

      await act(async () =>
        childAnswers[0].resolve({ included: mockData, links: {} })
      )

      expect(result.current.data).toEqual(parentFiles)
    })
  })
})
