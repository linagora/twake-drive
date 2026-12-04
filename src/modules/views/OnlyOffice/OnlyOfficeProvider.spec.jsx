import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'

import { useClient, useQuery } from 'cozy-client'
import { fetchOwn } from 'cozy-client/dist/models/permission'
import { useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import {
  OnlyOfficeProvider,
  useOnlyOfficeContext
} from '@/modules/views/OnlyOffice/OnlyOfficeProvider'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: jest.fn(),
  useQuery: jest.fn()
}))
jest.mock('cozy-client/dist/models/permission', () => ({
  ...jest.requireActual('cozy-client/dist/models/permission'),
  fetchOwn: jest.fn()
}))
jest.mock('cozy-realtime', () =>
  jest.fn().mockImplementation(() => ({
    subscribe: jest.fn(),
    on: jest.fn(),
    removeListener: jest.fn(),
    stop: jest.fn()
  }))
)
jest.mock('cozy-sharing', () => ({
  ...jest.requireActual('cozy-sharing'),
  useSharingContext: jest.fn()
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: jest.fn()
}))
jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams()]
}))

const wrapper = ({ children }) => (
  <OnlyOfficeProvider fileId="file-id" driveId="drive-id" isReadOnly={false}>
    {children}
  </OnlyOfficeProvider>
)

describe('OnlyOfficeProvider', () => {
  it('resumes edit mode for a public PDF whose own rule grants write access', async () => {
    const file = { id: 'pdf-id', class: 'pdf', dir_id: 'folder-id' }
    useSharingContext.mockReturnValue({ hasWriteAccess: () => false })
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    useQuery.mockReturnValue({ data: file })
    useClient.mockReturnValue({
      plugins: { realtime: { subscribe: jest.fn(), unsubscribe: jest.fn() } }
    })
    fetchOwn.mockResolvedValue([
      { type: 'io.cozy.files', values: [file.dir_id], verbs: ['GET'] },
      { type: 'io.cozy.files', values: [file.id], verbs: ['PUT'] }
    ])

    const { result } = renderHook(() => useOnlyOfficeContext(), {
      wrapper: ({ children }) => (
        <OnlyOfficeProvider fileId={file.id} isPublic isReadOnly>
          {children}
        </OnlyOfficeProvider>
      )
    })
    expect(result.current.isReadOnly).toBe(true)
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))
    expect(result.current.isReadOnly).toBe(false)
  })

  it('switches a received PDF to view mode when access is revoked and back when restored', async () => {
    let writable = true
    const sharing = {
      allLoaded: true,
      sharings: [],
      hasWriteAccess: () => writable
    }
    useSharingContext.mockReturnValue(sharing)
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    useQuery.mockReturnValue({
      data: { class: 'pdf', mime: 'application/pdf' }
    })
    useClient.mockReturnValue({
      plugins: { realtime: { subscribe: jest.fn(), unsubscribe: jest.fn() } },
      getQueryFromState: () => null,
      query: async () => ({ data: [] })
    })

    const { result, rerender } = renderHook(() => useOnlyOfficeContext(), {
      wrapper
    })
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))
    writable = false
    rerender()
    expect(result.current.editorMode).toBe('view')
    expect(result.current.isReadOnly).toBe(true)
    writable = true
    rerender()
    expect(result.current.editorMode).toBe('edit')
    expect(result.current.isReadOnly).toBe(false)
  })

  it('switches to view mode when write access is revoked and back when restored', async () => {
    const hasWriteAccess = jest.fn(() => true)
    useSharingContext.mockReturnValue({ hasWriteAccess })
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    useQuery.mockReturnValue({ data: { trashed: false } })
    useClient.mockReturnValue({
      plugins: {
        realtime: { subscribe: jest.fn(), unsubscribe: jest.fn() }
      }
    })

    const { result, rerender } = renderHook(() => useOnlyOfficeContext(), {
      wrapper
    })

    await waitFor(() => expect(result.current.editorMode).toBe('edit'))
    expect(result.current.isEditorModeView).toBe(false)
    expect(result.current.isReadOnly).toBe(false)

    hasWriteAccess.mockReturnValue(false)
    rerender()
    expect(result.current.editorMode).toBe('view')
    expect(result.current.isEditorModeView).toBe(true)
    expect(result.current.isReadOnly).toBe(true)

    hasWriteAccess.mockReturnValue(true)
    rerender()
    expect(result.current.editorMode).toBe('edit')
    expect(result.current.isEditorModeView).toBe(false)
    expect(result.current.isReadOnly).toBe(false)
  })
})
