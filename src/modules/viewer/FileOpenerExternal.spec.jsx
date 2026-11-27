import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import FileOpenerExternal from './FileOpenerExternal'
import AppLike from 'test/components/AppLike'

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

const mockViewer = jest.fn(({ files }) => (
  <div>
    <span>Viewer</span>
    {files[0].name}
  </div>
))

jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: props => mockViewer(props)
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

describe('FileOpenerExternal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    flag('drive.office.enabled', true)
    flag('drive.office.touchScreen.enabled', true)
  })

  afterEach(() => {
    flag('drive.office.enabled', null)
    flag('drive.office.touchScreen.enabled', null)
    flag('drive.onlyoffice.pdf-editing.enabled', null)
  })

  const setup = ({ file, query }) => {
    const client = createMockClient({})
    client.fetchQueryAndGetFromState =
      query || jest.fn().mockResolvedValue({ data: file })
    window.location.hash = `#/file/${file._id}`

    return render(
      <AppLike client={client}>
        <Routes>
          <Route path="/file/:fileId" element={<FileOpenerExternal />} />
          <Route
            path="/onlyoffice/:fileId"
            element={<div>OnlyOffice editor</div>}
          />
        </Routes>
      </AppLike>
    )
  }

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
})
