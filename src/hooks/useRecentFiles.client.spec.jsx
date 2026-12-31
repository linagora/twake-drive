import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'

import CozyClient, { CozyProvider } from 'cozy-client'
import { useDataProxy } from 'cozy-dataproxy-lib'
import CozyStackClient from 'cozy-stack-client'

import useDataProxyRecents from './useRecentFiles'

jest.mock('cozy-dataproxy-lib', () => ({ useDataProxy: jest.fn() }))

jest.mock('cozy-flags', () => ({
  __esModule: true,
  default: name => name === 'home.wallpaper-personalization.enabled'
}))

jest.mock('@/lib/logger', () => ({ warn: jest.fn(), error: jest.fn() }))

describe('useDataProxyRecents with a real client', () => {
  it('shows no file of /Settings when the Settings folders query fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    jest.spyOn(console, 'log').mockImplementation(() => {})
    const stackClient = new CozyStackClient({ uri: 'https://alice.example' })
    jest
      .spyOn(stackClient, 'fetchJSON')
      .mockRejectedValue(new Error('500 Internal Server Error'))
    const client = new CozyClient({ stackClient })
    // useQuery does not await the query it starts: the store keeps its error.
    const query = client.query.bind(client)
    jest
      .spyOn(client, 'query')
      .mockImplementation((...args) => query(...args).catch(() => null))
    useDataProxy.mockReturnValue({
      dataProxyServicesAvailable: true,
      recents: jest.fn().mockResolvedValue([
        { _id: 'shortcut', dir_id: 'settings-home' },
        { _id: 'document', dir_id: 'documents' }
      ])
    })

    const { result } = renderHook(() => useDataProxyRecents(), {
      wrapper: ({ children }) => (
        <CozyProvider client={client}>{children}</CozyProvider>
      )
    })

    await waitFor(() => expect(result.current.fetchStatus).toBe('failed'))
    expect(result.current.data).toEqual([])
  })
})
