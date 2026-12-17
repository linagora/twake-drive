import { act, renderHook, waitFor } from '@testing-library/react'

import { useClient } from 'cozy-client'

import useSearch from './useSearch'

import {
  indexFiles,
  isStackSearchUnavailable,
  searchFilesOnStack
} from '@/modules/search/components/helpers'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: jest.fn()
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => () => ({
  isDesktop: true
}))
jest.mock('@/hooks/useDebounce', () => value => value)
jest.mock('@/lib/logger', () => ({ error: jest.fn() }))
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  isOfficeEnabled: () => false
}))
jest.mock('@/modules/search/components/helpers', () => ({
  indexFiles: jest.fn(),
  isStackSearchUnavailable: jest.fn(),
  searchFilesOnStack: jest.fn()
}))

const file = id => ({
  id,
  name: `${id}.txt`,
  path: '/',
  url: `/folder/d/file/${id}`
})

describe('useSearch', () => {
  beforeEach(() => {
    useClient.mockReturnValue({})
    jest.clearAllMocks()
  })

  it('searches with the stack and fetches the next pages', async () => {
    isStackSearchUnavailable.mockReturnValue(false)
    const snippet = { text: 'the report', ranges: [[4, 6]] }
    searchFilesOnStack
      .mockResolvedValueOnce({
        files: [{ ...file('a'), snippet }],
        cursor: 'c1'
      })
      .mockResolvedValueOnce({ files: [file('b')], cursor: null })

    const { result } = renderHook(() => useSearch('rep', { limit: 1 }))
    await act(() => result.current.makeIndexes())
    await waitFor(() => expect(result.current.suggestions).toHaveLength(1))
    expect(result.current.suggestions[0].snippet).toBe(snippet)
    expect(result.current.hasMore).toBe(true)
    expect(indexFiles).not.toHaveBeenCalled()

    await act(() => result.current.fetchMore())
    expect(searchFilesOnStack).toHaveBeenLastCalledWith({}, 'rep', {
      limit: 1,
      cursor: 'c1'
    })
    expect(result.current.suggestions.map(s => s.title)).toEqual([
      'a.txt',
      'b.txt'
    ])
    expect(result.current.hasMore).toBe(false)
  })

  it('drops the results of an older search that come last', async () => {
    isStackSearchUnavailable.mockReturnValue(false)
    let resolveOld
    searchFilesOnStack
      .mockReturnValueOnce(new Promise(resolve => (resolveOld = resolve)))
      .mockResolvedValueOnce({ files: [file('new')], cursor: null })

    const { result, rerender } = renderHook(({ term }) => useSearch(term), {
      initialProps: { term: 'ab' }
    })
    rerender({ term: 'abc' })
    await waitFor(() => expect(result.current.query).toBe('abc'))
    await act(async () => resolveOld({ files: [file('old')], cursor: 'c1' }))
    expect(result.current.suggestions.map(s => s.id)).toEqual(['new'])
    expect(result.current.hasMore).toBe(false)
  })

  it('has no next page once the stack cannot search', async () => {
    isStackSearchUnavailable.mockReturnValue(false)
    searchFilesOnStack
      .mockResolvedValueOnce({ files: [file('a')], cursor: 'c1' })
      .mockResolvedValueOnce(null)

    const { result } = renderHook(() => useSearch('rep', { limit: 1 }))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    await act(() => result.current.fetchMore())
    expect(result.current.hasMore).toBe(false)
    expect(result.current.suggestions).toHaveLength(1)
  })

  it('falls back on the local index when the stack cannot search', async () => {
    isStackSearchUnavailable.mockReturnValue(true)
    searchFilesOnStack.mockResolvedValue(null)
    indexFiles.mockResolvedValue({ search: () => [file('a'), file('b')] })

    const { result } = renderHook(() => useSearch('rep', { limit: 1 }))
    await waitFor(() => expect(result.current.suggestions).toHaveLength(1))
    expect(indexFiles).toHaveBeenCalled()
    expect(result.current.hasMore).toBe(true)

    await act(() => result.current.fetchMore())
    expect(result.current.suggestions).toHaveLength(2)
  })

  it('falls back on the local index when the stack search fails', async () => {
    isStackSearchUnavailable.mockReturnValue(false)
    searchFilesOnStack.mockRejectedValue({ status: 500 })
    indexFiles.mockResolvedValue({ search: () => [file('a')] })

    const { result } = renderHook(() => useSearch('rep'))
    await waitFor(() => expect(result.current.suggestions).toHaveLength(1))
    expect(indexFiles).toHaveBeenCalled()
  })
})
