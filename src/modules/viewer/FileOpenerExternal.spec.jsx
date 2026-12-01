import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import React, { useEffect } from 'react'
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

jest.mock('cozy-ui/transpiled/react/Avatar', () => () => null)

jest.mock('react-pdf', () => ({
  Document: ({ children, onLoadSuccess }) => {
    useEffect(() => onLoadSuccess({ numPages: 1 }), [onLoadSuccess])
    return children
  },
  Page: () => null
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

const officePointer = {
  ...pointerFile,
  name: docxFile.name,
  path: docxFile.path,
  mime: docxFile.mime,
  class: docxFile.class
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

const competingApp = {
  _id: 'other',
  _type: 'io.cozy.apps',
  slug: 'other',
  pointers: [{ mime: pointerFile.mime }]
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
    flag('drive.office.write', null)
    flag('drive.onlyoffice.pdf-editing.enabled', null)
    flag('drive.new-file-viewer-ui.enabled', null)
    flag('drive.docs-v2.enabled', null)
    flag('boards.client-url', null)
  })

  // A pointer needs the app catalog in the store, which the mock client never
  // fills: those tests answer through a real client instead
  const setup = ({
    file,
    query,
    onReadyToUse,
    service,
    catalog,
    sharingContextValue,
    previewUrl
  }) => {
    const client = catalog
      ? new CozyClient({ uri: 'https://alice.cozy.example' })
      : createMockClient({
          clientOptions: { uri: 'https://alice.cozy.example' }
        })
    if (catalog) {
      client.requestQuery = jest.fn(async query => {
        if (query.doctype !== 'io.cozy.apps') return { data: file }
        return { data: await catalog }
      })
    } else {
      client.fetchQueryAndGetFromState =
        query || jest.fn().mockResolvedValue({ data: file })
    }
    if (previewUrl) {
      const collection = client.collection.bind(client)
      client.collection = (...args) => {
        const result = collection(...args)
        if (args[0] === 'io.cozy.files')
          result.getDownloadLinkById = async () => previewUrl
        return result
      }
    }
    window.location.hash = service ? '#/' : `#/file/${file._id}`

    render(
      <AppLike client={client} sharingContextValue={sharingContextValue}>
        <Routes>
          <Route
            path="/file/:fileId"
            element={<FileOpenerExternal onReadyToUse={onReadyToUse} />}
          />
          <Route
            path="/"
            element={
              <FileOpenerExternal
                service={service}
                fileId={file.id}
                onReadyToUse={onReadyToUse}
              />
            }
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
    setup({ file: pointerFile, catalog: [boardsApp] })

    await waitFor(() =>
      expect(replaceLocation).toHaveBeenCalledWith(
        'https://boards.example/boards/team%2Fone'
      )
    )
    expect(mockViewer).not.toHaveBeenCalled()
  })

  it('keeps a direct link in the viewer with the flag off, without reading the catalog', async () => {
    flag('boards.client-url', 'https://boards.example')
    const client = setup({
      file: pointerFile,
      catalog: [boardsApp, competingApp]
    })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Share file' }).length
    ).toBeGreaterThan(0)
    expect(replaceLocation).not.toHaveBeenCalled()
    expect(
      client.requestQuery.mock.calls.map(([query]) => query.doctype)
    ).not.toContain('io.cozy.apps')
  })

  it('reports an ambiguous direct link as unavailable instead of using the file viewer', async () => {
    flag('drive.docs-v2.enabled', true)
    flag('boards.client-url', 'https://boards.example')
    setup({ file: pointerFile, catalog: [boardsApp, competingApp] })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This file is not available'
    )
    expect(screen.queryByText('Viewer')).toBe(null)
    expect(replaceLocation).not.toHaveBeenCalled()
  })

  it('reports the protected Docs link as unavailable instead of opening the ordinary ID', async () => {
    flag('drive.docs-v2.enabled', true)
    flag('boards.client-url', 'https://boards.example')
    setup({ file: protectedDocsFile, catalog: [boardsApp] })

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
    ['a protected pointer', protectedDocsFile, [boardsApp]],
    ['an ambiguous pointer', pointerFile, [boardsApp, competingApp]]
  ])(
    'keeps %s in embedded OPEN without desktop panel sharing',
    async (_, file, catalog) => {
      const Viewer = jest.requireActual('cozy-viewer').default
      mockViewer.mockImplementation(props => <Viewer {...props} />)
      flag('drive.docs-v2.enabled', true)
      flag('drive.new-file-viewer-ui.enabled', true)
      const client = setup({ file, service: { terminate: jest.fn() }, catalog })

      expect(
        await screen.findByRole('heading', { name: 'Details' })
      ).toBeInTheDocument()
      if (file === pointerFile) {
        await waitFor(() => {
          expect(client.getQueryFromState('io.cozy.apps').fetchStatus).toBe(
            'loaded'
          )
        })
      }
      expect(screen.queryByRole('button', { name: 'Manage access' })).toBe(null)
      expect(replaceLocation).not.toHaveBeenCalled()
    }
  )

  it.each(['ambiguous', 'failed', 'single claimant'])(
    'keeps the desktop OPEN preview and applies the fallback policy for a %s catalogue',
    async status => {
      const Viewer = jest.requireActual('cozy-viewer').default
      mockViewer.mockImplementation(props => <Viewer {...props} />)
      flag('drive.docs-v2.enabled', true)
      flag('drive.new-file-viewer-ui.enabled', true)
      const app = { ...boardsApp, pointers: [{ mime: officePointer.mime }] }
      const other = {
        ...competingApp,
        pointers: [{ mime: officePointer.mime }]
      }
      const service = { terminate: jest.fn() }
      const onReadyToUse = jest.fn()
      const canUseFallback = status === 'single claimant'
      const pending = Promise.withResolvers()
      const client = setup({
        file: officePointer,
        service,
        onReadyToUse,
        catalog: pending.promise
      })

      expect(
        await screen.findByRole('button', { name: 'Close' })
      ).toBeInTheDocument()
      expect(screen.getByRole('progressbar')).toBeInTheDocument()
      expect(screen.queryByTestId('viewer-toolbar')).toBe(null)
      expect(screen.queryByRole('heading', { name: 'Details' })).toBe(null)
      expect(onReadyToUse).not.toHaveBeenCalled()
      await act(async () => {
        if (status === 'failed')
          pending.reject(new Error('Catalogue unavailable'))
        else pending.resolve(canUseFallback ? [app] : [app, other])
      })
      await waitFor(() => {
        expect(client.getQueryFromState('io.cozy.apps').fetchStatus).toBe(
          status === 'failed' ? 'failed' : 'loaded'
        )
      })
      expect(onReadyToUse).toHaveBeenCalledTimes(1)
      if (canUseFallback) {
        expect(await screen.findByText('OnlyOffice editor')).toBeInTheDocument()
        return
      }
      expect(
        await screen.findByRole('heading', { name: 'Details' })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Download this file' })
      ).toBeInTheDocument()
      expect(screen.queryByRole('progressbar')).toBe(null)
      expect(screen.queryByTestId('viewer-toolbar')).toBe(null)
      expect(screen.queryByRole('button', { name: /share/i })).toBe(null)
      expect(screen.queryByRole('button', { name: 'Manage access' })).toBe(null)
      expect(
        screen.queryByRole('button', { name: 'Open with Only Office' })
      ).toBe(null)
      expect(screen.queryByText('OnlyOffice editor')).toBe(null)
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(service.terminate).toHaveBeenCalledTimes(1)
    }
  )

  it('only reports readiness once when the OPEN frame widens during discovery', async () => {
    const width = window.innerWidth
    const pending = Promise.withResolvers()
    const onReadyToUse = jest.fn()
    try {
      window.innerWidth = 720
      flag('drive.docs-v2.enabled', true)
      setup({
        file: pointerFile,
        service: { terminate: jest.fn() },
        onReadyToUse,
        catalog: pending.promise
      })
      expect(await screen.findByText(pointerFile.name)).toBeInTheDocument()
      expect(onReadyToUse).toHaveBeenCalledTimes(1)

      act(() => {
        window.innerWidth = 1280
        fireEvent(window, new Event('resize'))
      })
      expect(
        await screen.findByRole('button', { name: 'Close' })
      ).toBeInTheDocument()
      expect(screen.queryByText(pointerFile.name)).toBe(null)

      await act(async () => pending.resolve([boardsApp]))
      expect(await screen.findByText(pointerFile.name)).toBeInTheDocument()
      expect(onReadyToUse).toHaveBeenCalledTimes(1)
    } finally {
      window.innerWidth = width
    }
  })

  it.each(['Close', 'Escape'])(
    'terminates OPEN once with %s and does not report late readiness',
    async action => {
      flag('drive.docs-v2.enabled', true)
      const service = { terminate: jest.fn() }
      const onReadyToUse = jest.fn()
      const pending = Promise.withResolvers()
      setup({
        file: pointerFile,
        service,
        onReadyToUse,
        catalog: pending.promise
      })

      const close = await screen.findByRole('button', { name: 'Close' })
      if (action === 'Close') fireEvent.click(close)
      else fireEvent.keyDown(document, { key: 'Escape' })
      expect(service.terminate).toHaveBeenCalledTimes(1)

      await act(async () => pending.resolve([boardsApp]))
      expect(await screen.findByText(pointerFile.name)).toBeInTheDocument()
      expect(onReadyToUse).not.toHaveBeenCalled()
    }
  )

  it.each([false, true])(
    'controls Office PDF Edit in embedded OPEN when ambiguity is %s',
    async isAmbiguous => {
      const Viewer = jest.requireActual('cozy-viewer').default
      mockViewer.mockImplementation(props => <Viewer {...props} />)
      flag('drive.docs-v2.enabled', true)
      flag('drive.office.write', true)
      flag('drive.new-file-viewer-ui.enabled', true)
      flag('drive.onlyoffice.pdf-editing.enabled', true)
      const pointer = { mime: pdfFile.mime }
      setup({
        file: {
          ...pdfFile,
          metadata: pointerFile.metadata,
          size: 1024,
          created_at: pointerFile.created_at,
          updated_at: pointerFile.updated_at
        },
        service: { terminate: jest.fn() },
        catalog: isAmbiguous
          ? [
              { ...boardsApp, pointers: [pointer] },
              { ...competingApp, pointers: [pointer] }
            ]
          : [boardsApp],
        sharingContextValue: {
          allLoaded: true,
          hasWriteAccess: () => true,
          getSharedParentPath: () => null,
          hasSharedParent: () => false,
          getRecipients: () => []
        },
        previewUrl: '/synthetic.pdf'
      })

      expect(
        await screen.findByRole('button', { name: 'Zoom in' })
      ).toBeInTheDocument()
      const edit = screen.queryByTestId('pdf-edit-button')
      if (isAmbiguous) expect(edit).toBe(null)
      else {
        expect(edit).toBeInTheDocument()
        fireEvent.click(edit)
        expect(await screen.findByText('OnlyOffice editor')).toBeInTheDocument()
      }
    }
  )

  it('keeps the normal embedded OPEN controls for a single claimant', async () => {
    flag('drive.docs-v2.enabled', true)
    flag('boards.client-url', 'https://boards.example')
    setup({
      file: pointerFile,
      service: { terminate: jest.fn() },
      catalog: [boardsApp]
    })

    expect(await screen.findByText(pointerFile.name)).toBeInTheDocument()
    expect(
      (await screen.findAllByRole('button', { name: 'Share file' })).length
    ).toBeGreaterThan(0)
    expect(replaceLocation).not.toHaveBeenCalled()
  })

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
