import { render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import CozyClient from 'cozy-client'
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

const mockViewer = jest.fn(() => <div>Viewer</div>)

jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: props => mockViewer(props),
  SharingButton: () => null,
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

const noteFile = {
  _id: 'file-note-id',
  id: 'file-note-id',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Journal.cozy-note',
  class: 'text',
  path: '/Journal.cozy-note'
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

  const setup = ({ file, onReadyToUse }) => {
    const client = new CozyClient({})
    client.query = jest.fn().mockResolvedValue({ data: file })
    window.location.hash = `#/file/${file._id}`

    return render(
      <AppLike client={client}>
        <Routes>
          <Route
            path="/file/:fileId"
            element={<FileOpenerExternal onReadyToUse={onReadyToUse} />}
          />
          <Route
            path="/onlyoffice/:fileId"
            element={<div>OnlyOffice editor</div>}
          />
        </Routes>
      </AppLike>
    )
  }

  it('tells the caller of an intent once the file shows', async () => {
    const onReadyToUse = jest.fn()

    setup({ file: pdfFile, onReadyToUse })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })

  it('redirects an Office file straight to the OnlyOffice editor', async () => {
    setup({ file: docxFile })

    expect(await screen.findByText('OnlyOffice editor')).toBeInTheDocument()
    expect(mockViewer).not.toHaveBeenCalled()
  })

  it('redirects a PDF straight to OnlyOffice when PDF editing is explicitly enabled', async () => {
    flag('drive.onlyoffice.pdf-editing.enabled', true)

    setup({ file: pdfFile })

    expect(await screen.findByText('OnlyOffice editor')).toBeInTheDocument()
    expect(mockViewer).not.toHaveBeenCalled()
  })

  it('renders the viewer for a PDF when PDF editing flag is absent or disabled', async () => {
    setup({ file: pdfFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
  })

  it('never offers OnlyOffice for a note, even without its mime', async () => {
    setup({ file: noteFile })

    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    const { componentsProps } = mockViewer.mock.calls[0][0]
    expect(componentsProps.OnlyOfficeViewer.isEnabled).toBe(false)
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
      const client = new CozyClient({ uri: 'https://alice.cozy.example' })
      client.query = query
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
      mockViewer.mockImplementationOnce(({ children }) => <div>{children}</div>)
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
