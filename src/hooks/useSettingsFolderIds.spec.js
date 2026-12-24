import { renderHook } from '@testing-library/react'

import { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import { useSettingsFolderIds } from './useSettingsFolderIds'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: jest.fn()
}))

jest.mock('cozy-flags', () => ({
  __esModule: true,
  default: jest.fn()
}))

jest.mock('@/lib/logger', () => ({ warn: jest.fn() }))

const folders = [
  { _id: 'settings', path: '/Settings' },
  { _id: 'home', path: '/Settings/Home' },
  { _id: 'sibling', path: '/Settings 2' }
]

const mockQueryResult = result => {
  useQuery.mockReturnValue({
    data: folders,
    fetchStatus: 'loaded',
    hasMore: false,
    fetchMore: jest.fn(),
    ...result
  })
}

describe('useSettingsFolderIds', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    flag.mockReturnValue(true)
  })

  it('hides nothing and queries nothing when the Drive root shows /Settings', () => {
    flag.mockReturnValue(false)
    mockQueryResult({ fetchStatus: 'pending', data: null })

    const { result } = renderHook(() => useSettingsFolderIds())

    expect(result.current.folderIds).toEqual(new Set())
    expect(useQuery.mock.calls[0][1]).toMatchObject({ enabled: false })
  })

  it('gives the ids of /Settings and its subfolders once loaded', () => {
    mockQueryResult()

    const { result } = renderHook(() => useSettingsFolderIds())

    expect(result.current.folderIds).toEqual(new Set(['settings', 'home']))
    expect(result.current.error).toBe(null)
  })

  it('gives no ids while the folders are loading', () => {
    mockQueryResult({ fetchStatus: 'loading', data: null })

    const { result } = renderHook(() => useSettingsFolderIds())

    expect(result.current.folderIds).toBe(null)
  })

  it('loads the next page and gives no ids until the last one', () => {
    const fetchMore = jest.fn().mockResolvedValue({})
    mockQueryResult({ hasMore: true, fetchMore })

    const { result } = renderHook(() => useSettingsFolderIds())

    expect(fetchMore).toHaveBeenCalledTimes(1)
    expect(result.current.folderIds).toBe(null)
  })

  it('reports a failed load without giving ids', () => {
    const lastError = new Error('boom')
    mockQueryResult({ fetchStatus: 'failed', data: null, lastError })

    const { result } = renderHook(() => useSettingsFolderIds())

    expect(result.current.folderIds).toBe(null)
    expect(result.current.error).toBe(lastError)
  })
})
