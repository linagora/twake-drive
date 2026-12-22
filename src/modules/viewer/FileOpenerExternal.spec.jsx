import { act, render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import CozyClient, { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import FileOpenerExternal from './FileOpenerExternal'
import AppLike from 'test/components/AppLike'

import { replaceLocation } from '@/hooks/helpers'

jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))

jest.mock('@/components/FilesRealTimeQueries', () => ({
  ensureFileHasPath: jest.fn().mockImplementation(file => Promise.resolve(file))
}))

jest.mock('cozy-flags', () => {
  const flags = {}
  const flag = jest.fn((name, value) => {
    if (value !== undefined) {
      flags[name] = value
    }
    return flags[name] ?? null
  })
  return { __esModule: true, default: flag }
})

const FakeViewer = ({ files, children }) => (
  <div>
    <span>Viewer</span>
    {files[0].name}
    {children}
  </div>
)
const mockViewer = jest.fn(FakeViewer)

jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: props => mockViewer(props),
  SharingButton: () => <button>Share file</button>,
  ForwardOrDownloadButton: () => null
}))

const docxFile = {
  _id: 'file-docx-id',
  id: 'file-docx-id',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Rapport.docx',
  class: 'text',
  mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  path: '/Rapport.docx'
}

const pdfFile = {
  _id: 'file-pdf-id',
  id: 'file-pdf-id',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Rapport.pdf',
  class: 'pdf',
  mime: 'application/pdf',
  path: '/Rapport.pdf'
}

const pointerFile = {
  ...docxFile,
  name: 'Board',
  path: '/Board',
  mime: 'application/vnd.example.board',
  class: 'unknown',
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
  metadata: { externalId: 'team/one' }
}

const protectedDocsFile = {
  ...pointerFile,
  mime: 'application/vnd.twake.docs',
  name: 'Plan.docs-note',
  pointer: { externalId: '20288689-db7a-4f26-80ae-9362779a4d5f' }
}

const boardsApp = {
  _id: 'boards',
  _type: 'io.cozy.apps',
  slug: 'boards',
  client_url_flag: 'boards.client-url',
  pointers: [
    { mime: pointerFile.mime, open: '/boards/{externalId}' },
    { mime: protectedDocsFile.mime, open: '/docs/{externalId}' }
  ]
}

describe('FileOpenerExternal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockViewer.mockImplementation(FakeViewer)
    flag('drive.office.enabled', true)
    flag('drive.office.touchScreen.enabled', true)
  })

  afterEach(() => {
    flag('drive.office.enabled', null)
    flag('drive.office.touchScreen.enabled', null)
    flag('drive.onlyoffice.pdf-editing.enabled', null)
    flag('drive.new-file-viewer-ui.enabled', null)
    flag('drive.docs-v2.enabled', null)
    flag('boards.client-url', null)
  })

  // A pointer needs the app catalog in the store, which the mock client never
  // fills: those tests answer through a real client instead
  const setup = ({ file, query, onReadyToUse, service, catalog }) => {
    const client = catalog
      ? new CozyClient({ uri: 'https://alice.cozy.example' })
      : createMockClient({
          clientOptions: { uri: 'https://alice.cozy.example' }
        })
    if (catalog) {
      client.requestQuery = jest.fn(async query => ({
        data: query.doctype === 'io.cozy.apps' ? [boardsApp] : file
      }))
    } else {
      client.fetchQueryAndGetFromState =
        query || jest.fn().mockResolvedValue({ data: file })
    }
    window.location.hash = service ? '#/' : `#/file/${file._id}`

    render(
      <AppLike client={client}>
        <Routes>
          <Route
            path="/file/:fileId"
            element={<FileOpenerExternal onReadyToUse={onReadyToUse} />}
          />
          <Route
            path="/"
            element={<FileOpenerExternal service={service} fileId={file.id} />}
          />
          <Route
            path="/onlyoffice/:fileId"
            element={<div>OnlyOffice editor</div>}
          />
        </Routes>
      </AppLike>
    )
    return client
  }

  it('tells the caller of an intent once the file shows', async () => {
    const onReadyToUse = jest.fn()

    setup({ file: pdfFile, onReadyToUse })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Share file' }).length
    ).toBeGreaterThan(0)
    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })

  it.each(['success', 'error'])(
    'keeps B after a late %s for A',
    async outcome => {
      const pending = Promise.withResolvers()
      const next = { ...pdfFile, id: 'next', _id: 'next', name: 'Next.pdf' }
      setup({
        file: pdfFile,
        query: ({ definition }) =>
          definition.id === pdfFile.id
            ? pending.promise
            : Promise.resolve({ data: next })
      })
      await act(async () => {
        window.location.hash = '#/file/next'
        window.dispatchEvent(new PopStateEvent('popstate'))
      })
      expect(await screen.findByText('Next.pdf')).toBeInTheDocument()
      await act(async () => {
        if (outcome === 'error') pending.reject(new Error('late error'))
        else pending.resolve({ data: pdfFile })
      })
      expect(screen.getByText('Next.pdf')).toBeInTheDocument()
    }
  )

  it('hands a direct Drive link to the pointer app without mounting the viewer', async () => {
    flag('drive.docs-v2.enabled', true)
    flag('boards.client-url', 'https://boards.example')
    setup({ file: pointerFile, catalog: true })

    await waitFor(() =>
      expect(replaceLocation).toHaveBeenCalledWith(
        'https://boards.example/boards/team%2Fone'
      )
    )
    expect(mockViewer).not.toHaveBeenCalled()
  })

  it.each([
    ['a direct link with the flag off', false, null],
    ['an embedded OPEN intent with the flag on', true, { terminate: jest.fn() }]
  ])(
    'keeps %s in the viewer without requesting the catalog',
    async (_, enabled, service) => {
      flag('drive.docs-v2.enabled', enabled)
      flag('boards.client-url', 'https://boards.example')
      const client = setup({ file: pointerFile, service, catalog: true })

      expect(await screen.findByText('Viewer')).toBeInTheDocument()
      expect(replaceLocation).not.toHaveBeenCalled()
      expect(
        client.requestQuery.mock.calls.map(([query]) => query.doctype)
      ).not.toContain('io.cozy.apps')
    }
  )

  it('reports the protected Docs link as unavailable instead of opening the ordinary ID', async () => {
    flag('drive.docs-v2.enabled', true)
    flag('boards.client-url', 'https://boards.example')
    setup({ file: protectedDocsFile, catalog: true })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This file is not available'
    )
    expect(screen.queryByText('Viewer')).toBe(null)
    expect(replaceLocation).not.toHaveBeenCalled()
  })

  it('keeps the embedded OPEN intent in Drive for a protected document', async () => {
    flag('drive.docs-v2.enabled', true)
    setup({ file: protectedDocsFile, service: { terminate: jest.fn() } })

    expect(await screen.findByText('Plan.docs-note')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Share file' })).toBe(null)
    expect(replaceLocation).not.toHaveBeenCalled()
  })

  it.each([
    [protectedDocsFile.name, protectedDocsFile, false],
    [pointerFile.name, pointerFile, true]
  ])(
    'controls sharing in the desktop OPEN panel for %s',
    async (_, file, canShare) => {
      const Viewer = jest.requireActual('cozy-viewer').default
      mockViewer.mockImplementation(props => <Viewer {...props} />)
      flag('drive.docs-v2.enabled', true)
      flag('drive.new-file-viewer-ui.enabled', true)
      setup({ file, service: { terminate: jest.fn() } })

      expect(
        await screen.findByRole('heading', { name: 'Details' })
      ).toBeInTheDocument()
      const manageAccess = screen.queryByRole('button', {
        name: 'Manage access'
      })
      if (canShare) expect(manageAccess).toBeInTheDocument()
      else expect(manageAccess).toBe(null)
    }
  )

  it('redirects an Office file straight to the OnlyOffice editor', async () => {
    setup({ file: docxFile })

    expect(await screen.findByText('OnlyOffice editor')).toBeInTheDocument()
    expect(mockViewer).not.toHaveBeenCalled()
  })

  it('opens a PDF in the viewer even when PDF editing is explicitly enabled', async () => {
    flag('drive.onlyoffice.pdf-editing.enabled', true)

    setup({ file: pdfFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    expect(screen.queryByText('OnlyOffice editor')).toBe(null)
  })

  it('renders the viewer for a PDF when PDF editing flag is absent or disabled', async () => {
    setup({ file: pdfFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
  })

  it('renders the viewer for a PDF when Office is disabled', async () => {
    flag('drive.office.enabled', false)
    flag('drive.office.touchScreen.enabled', false)

    setup({ file: pdfFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
  })

  it('renders the viewer for an Office file when Office is disabled', async () => {
    flag('drive.office.enabled', false)
    flag('drive.office.touchScreen.enabled', false)

    setup({ file: docxFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
  })

  describe('in the open intent', () => {
    const service = { terminate: jest.fn() }

    const setupIntent = ({ query, onReadyToUse }) => {
      const client = createMockClient({
        clientOptions: { uri: 'https://alice.cozy.example' }
      })
      client.fetchQueryAndGetFromState = ({ definition }) => query(definition)
      window.location.hash = '#/'
      render(
        <AppLike client={client}>
          <Routes>
            <Route
              path="/"
              element={
                <FileOpenerExternal
                  service={service}
                  fileId="file-pdf-id"
                  onReadyToUse={onReadyToUse}
                />
              }
            />
          </Routes>
        </AppLike>
      )
    }

    it('offers to open the file in a new tab', async () => {
      setupIntent({ query: jest.fn().mockResolvedValue({ data: pdfFile }) })

      expect(
        await screen.findByTestId('open-in-new-tab-button')
      ).toHaveAttribute('href', expect.stringContaining('#/file/file-pdf-id'))
    })

    it.each([
      [404, 'This file is not available'],
      [403, 'This file is not available'],
      [500, 'Something went wrong when opening the file.']
    ])('tells the user when the stack answers %s', async (status, message) => {
      const onReadyToUse = jest.fn()
      const query = jest.fn(async ({ doctype }) => {
        if (doctype !== 'io.cozy.files') return { data: null }
        throw Object.assign(new Error('Oops'), { status })
      })
      setupIntent({ query, onReadyToUse })

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(onReadyToUse).toHaveBeenCalledTimes(1)
    })
  })
})
