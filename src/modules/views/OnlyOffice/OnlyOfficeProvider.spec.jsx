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
let mockSearchParams
jest.mock('react-router-dom', () => ({
  useSearchParams: () => [mockSearchParams]
}))

const wrapper = ({ children }) => (
  <OnlyOfficeProvider fileId="file-id" driveId="drive-id" isReadOnly={false}>
    {children}
  </OnlyOfficeProvider>
)

describe('OnlyOfficeProvider', () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams()
  })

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

  it('keeps a tag-granted public PDF editable across equivalent results and while rechecking a rename', async () => {
    mockSearchParams = new URLSearchParams({ fromEdit: 'true' })
    const file = {
      id: 'pdf-id',
      name: 'before.pdf',
      class: 'pdf',
      tags: ['review']
    }
    useSharingContext.mockReturnValue({ hasWriteAccess: () => false })
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    useQuery.mockReturnValue({ data: null, fetchStatus: 'pending' })
    useClient.mockReturnValue({
      plugins: { realtime: { subscribe: jest.fn(), unsubscribe: jest.fn() } }
    })
    fetchOwn.mockResolvedValue([
      {
        type: 'io.cozy.files',
        selector: 'tags',
        values: ['review'],
        verbs: ['PUT']
      }
    ])

    const writableModes = []
    const { result, rerender } = renderHook(
      () => {
        const context = useOnlyOfficeContext()
        if (!context.isReadOnly) writableModes.push(context.editorMode)
        return context
      },
      {
        wrapper: ({ children }) => (
          <OnlyOfficeProvider fileId={file.id} isPublic isReadOnly>
            {children}
          </OnlyOfficeProvider>
        )
      }
    )
    expect(result.current.isPublicPdfGrantPending).toBe(true)
    useQuery.mockReturnValue({ data: file, fetchStatus: 'loaded' })
    rerender()
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))
    expect(writableModes[0]).toBe('edit')

    useQuery.mockReturnValue({
      data: { ...file, tags: ['review'] },
      fetchStatus: 'loaded'
    })
    rerender()
    expect(result.current.isReadOnly).toBe(false)
    expect(result.current.isPublicPdfGrantPending).toBe(false)

    fetchOwn.mockResolvedValueOnce([])
    const renamedFile = { ...file, name: 'after.pdf' }
    useQuery.mockReturnValue({ data: renamedFile, fetchStatus: 'loaded' })
    rerender()
    expect(result.current.file.name).toBe('after.pdf')
    expect(result.current.editorMode).toBe('edit')
    expect(result.current.isPublicPdfGrantPending).toBe(false)

    await waitFor(() => expect(result.current.editorMode).toBe('view'))
    expect(result.current.isPublicPdfGrantPending).toBe(false)

    useQuery.mockReturnValue({ data: file, fetchStatus: 'loaded' })
    rerender()
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))

    const movedOutsideGrant = {
      data: { ...file, tags: ['other'] },
      fetchStatus: 'loaded'
    }
    useQuery.mockReturnValue(movedOutsideGrant)
    rerender()
    expect(result.current.isReadOnly).toBe(true)
    expect(result.current.editorMode).toBe('view')

    useQuery.mockReturnValue({ data: file, fetchStatus: 'loaded' })
    rerender()
    expect(result.current.isReadOnly).toBe(true)
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))

    useQuery.mockReturnValue(movedOutsideGrant)
    rerender()
    await waitFor(() =>
      expect(result.current.isPublicPdfGrantPending).toBe(false)
    )
    expect(result.current.isReadOnly).toBe(true)
  })

  it('drops to view mode when a renamed public PDF no longer matches its name grant', async () => {
    mockSearchParams = new URLSearchParams({ fromEdit: 'true' })
    const file = { id: 'pdf-id', name: 'before.pdf', class: 'pdf' }
    useSharingContext.mockReturnValue({ hasWriteAccess: () => false })
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    useQuery.mockReturnValue({ data: file, fetchStatus: 'loaded' })
    useClient.mockReturnValue({
      plugins: { realtime: { subscribe: jest.fn(), unsubscribe: jest.fn() } }
    })
    fetchOwn.mockResolvedValue([
      {
        type: 'io.cozy.files',
        selector: 'name',
        values: ['before.pdf'],
        verbs: ['PUT']
      }
    ])

    const { result, rerender } = renderHook(() => useOnlyOfficeContext(), {
      wrapper: ({ children }) => (
        <OnlyOfficeProvider fileId={file.id} isPublic isReadOnly>
          {children}
        </OnlyOfficeProvider>
      )
    })
    await waitFor(() => expect(result.current.editorMode).toBe('edit'))

    useQuery.mockReturnValue({
      data: { ...file, name: 'after.pdf' },
      fetchStatus: 'loaded'
    })
    rerender()
    expect(result.current.editorMode).toBe('view')
    await waitFor(() =>
      expect(result.current.isPublicPdfGrantPending).toBe(false)
    )
    expect(result.current.isReadOnly).toBe(true)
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
