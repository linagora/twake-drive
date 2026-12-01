import { renderHook } from '@testing-library/react'

import { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import { usePointerApps } from '@/modules/externalApps/usePointerApps'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: jest.fn()
}))

const flagMock = flag as unknown as jest.Mock
const useQueryMock = useQuery as unknown as jest.Mock

const boards = {
  slug: 'boards',
  pointers: [{ mime: 'application/vnd.example.board', open: '/b/{externalId}' }]
}

describe('usePointerApps', () => {
  beforeEach(() => {
    useQueryMock.mockReturnValue({ data: [boards], fetchStatus: 'loaded' })
  })

  afterEach(() => {
    flagMock.mockImplementation(() => false)
  })

  it('knows no pointer and reads no app with drive.docs-v2.enabled off', () => {
    flagMock.mockImplementation(() => false)

    const { result } = renderHook(() => usePointerApps())

    expect(result.current).toEqual({ apps: [], loaded: true, failed: false })
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ enabled: false })
    )
  })

  it('reads the pointers of the apps with drive.docs-v2.enabled on', () => {
    flagMock.mockImplementation(name => name === 'drive.docs-v2.enabled')

    const { result } = renderHook(() => usePointerApps())

    expect(result.current).toEqual({
      apps: [boards],
      loaded: true,
      failed: false
    })
    expect(useQueryMock).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ enabled: true })
    )
  })
})
