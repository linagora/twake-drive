import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import { replaceLocation } from '@/hooks/helpers'
import { RedirectEditor } from '@/modules/views/editor/RedirectEditor'
import { useEditorOpen } from '@/modules/views/editor/useEditorOpen'

const mockClient = {
  getStackClient: () => ({ uri: 'https://bob.cozy.example' }),
  stackClient: { fetchJSON: jest.fn() }
}

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: () => mockClient
}))
jest.mock('cozy-client/dist/hooks/useClient', () => ({
  __esModule: true,
  default: () => mockClient
}))
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))
jest.mock('@/modules/views/editor/useEditorOpen', () => ({
  useEditorOpen: jest.fn()
}))

const renderRedirectEditor = (props = {}) =>
  render(
    <RedirectEditor fileId="file-id" slug="excalidraw" {...props}>
      <div data-testid="editor" />
    </RedirectEditor>
  )

describe('RedirectEditor', () => {
  it('mounts the editor once the file is known to live here', () => {
    useEditorOpen.mockReturnValue('local')

    renderRedirectEditor()

    expect(screen.queryByTestId('editor')).toBeInTheDocument()
  })

  it('holds the editor back while the stack resolves the file', () => {
    useEditorOpen.mockReturnValue('loading')

    renderRedirectEditor()

    expect(screen.queryByTestId('editor')).toBe(null)
  })

  it('never mounts the editor on a copy we are leaving', () => {
    useEditorOpen.mockReturnValue('redirecting')

    renderRedirectEditor()

    expect(screen.queryByTestId('editor')).toBe(null)
  })

  it('resolves the file through its shared drive', () => {
    useEditorOpen.mockReturnValue('local')

    renderRedirectEditor({ driveId: 'drive-id', slug: 'pdf' })

    expect(useEditorOpen).toHaveBeenCalledWith({
      fileId: 'file-id',
      driveId: 'drive-id',
      slug: 'pdf'
    })
  })

  it('drops the answer for a file the route has left', async () => {
    useEditorOpen.mockImplementation(
      jest.requireActual('@/modules/views/editor/useEditorOpen').useEditorOpen
    )
    const answers = {}
    mockClient.stackClient.fetchJSON.mockImplementation(
      (_method, path) => new Promise(resolve => (answers[path] = resolve))
    )
    const answer = instance => ({
      data: {
        attributes: {
          file_id: 'owner-file-id',
          protocol: 'https',
          instance,
          subdomain: 'flat',
          sharecode: 'abc123'
        }
      }
    })
    const renderFile = fileId => (
      <MemoryRouter future={ROUTER_FUTURE_FLAGS}>
        <RedirectEditor fileId={fileId} slug="pdf">
          <div data-testid="editor" />
        </RedirectEditor>
      </MemoryRouter>
    )

    const { rerender } = render(renderFile('file-a'))
    rerender(renderFile('file-b'))
    await act(async () =>
      answers['/editor/file-b/open'](answer('bob.cozy.example'))
    )
    await act(async () =>
      answers['/editor/file-a/open'](answer('alice.cozy.example'))
    )

    expect(replaceLocation).not.toHaveBeenCalled()
    expect(screen.queryByTestId('editor')).toBeInTheDocument()
  })
})
