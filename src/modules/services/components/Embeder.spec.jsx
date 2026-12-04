import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import React, { useEffect } from 'react'

import { CozyProvider, createMockClient } from 'cozy-client'
import flag from 'cozy-flags'
import { SharingContext } from 'cozy-sharing'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'
import { I18n } from 'twake-i18n'

import Embeder from './Embeder'

import en from '@/locales/en.json'

jest.mock('cozy-sharing', () => ({
  ...jest.requireActual('cozy-sharing'),
  __esModule: true,
  default: ({ children }) => children
}))
jest.mock('react-pdf', () => ({
  Document: ({ onLoadSuccess, children }) => {
    useEffect(() => onLoadSuccess({ numPages: 1 }), [onLoadSuccess])
    return <div>{children}</div>
  },
  Page: () => <p>PDF fixture page</p>
}))
jest.mock('@/lib/pdfjsWorker', () => ({}))
jest.mock('@/modules/views/OnlyOffice', () => ({ isInIntent, onIntentEnd }) => (
  <button type="button" onClick={onIntentEnd}>
    {isInIntent ? 'Editor in the intent' : 'Editor'}
  </button>
))

const officeFile = {
  _id: 'file-1',
  id: 'file-1',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Report.docx',
  class: 'text',
  mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  path: '/Report.docx'
}

const pdfFile = {
  ...officeFile,
  name: 'Report.pdf',
  class: 'pdf',
  mime: 'application/pdf',
  path: '/Report.pdf',
  dir_id: 'root',
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
  size: 1024
}

const sharing = {
  allLoaded: true,
  getSharedParentPath: () => null,
  hasSharedParent: () => false,
  hasWriteAccess: () => true,
  isOwner: () => true,
  getRecipients: () => [],
  getDocumentPermissions: () => null,
  getSharingLink: () => null,
  sharings: []
}

const setup = ({ data, file = officeFile, onReadyToUse = jest.fn() }) => {
  const service = { getData: () => data, terminate: jest.fn() }
  const client = createMockClient({
    clientOptions: { uri: 'https://alice.cozy.example' }
  })
  client.fetchQueryAndGetFromState = async () => ({ data: file })
  const collection = client.collection.bind(client)
  client.collection = (...args) =>
    Object.assign(collection(...args), {
      getDownloadLinkById: async () => '/fixture.pdf'
    })
  window.location.hash = '#/'
  render(
    <CozyProvider client={client}>
      <SharingContext.Provider value={sharing}>
        <CozyTheme>
          <BreakpointsProvider>
            <I18n lang="en" dictRequire={() => en}>
              <AlertProvider>
                <Embeder service={service} onReadyToUse={onReadyToUse} />
              </AlertProvider>
            </I18n>
          </BreakpointsProvider>
        </CozyTheme>
      </SharingContext.Provider>
    </CozyProvider>
  )
  return { service }
}

const setupPdf = ({ onlyOffice }) => {
  const flags = {
    'drive.office.enabled': true,
    'drive.office.touchScreen.enabled': true,
    'drive.office.write': true,
    'drive.onlyoffice.pdf-editing.enabled': onlyOffice,
    'drive.pdf-editor.enabled': true
  }
  flag.mockImplementation(key => flags[key] ?? false)
  setup({ data: { id: pdfFile.id }, file: pdfFile })
}

describe('Embeder', () => {
  beforeEach(() => {
    flag.mockImplementation(key => key === 'drive.office.enabled')
  })

  it('keeps the PDF preview and Drive link when OnlyOffice PDF is disabled', async () => {
    setupPdf({ onlyOffice: false })

    await waitFor(() => {
      expect(screen.queryByText('PDF fixture page')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
    const link = screen.getByTestId('open-in-new-tab-button')
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining('#/file/file-1')
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(window.location.hash).toBe('#/')
  })

  it('opens the embedded OnlyOffice editor from the PDF preview', async () => {
    setupPdf({ onlyOffice: true })

    const preview = await screen.findByTestId('pdfjs-viewer')
    fireEvent.click(await within(preview).findByTestId('pdf-edit-button'))

    expect(await screen.findByText('Editor in the intent')).toBeInTheDocument()
    expect(window.location.hash).toMatch(/^#\/onlyoffice\/file-1\?/)
  })

  it.each([
    ['of the Drive', undefined, '#/onlyoffice/file-1'],
    ['with a driveId', 'drive-1', '#/onlyoffice/drive-1/file-1']
  ])(
    'opens an Office file %s in the editor, which ends the intent',
    async (_, driveId, hash) => {
      const { service } = setup({
        data: { id: 'file-1' },
        file: { ...officeFile, driveId }
      })

      const editor = await screen.findByText('Editor in the intent')
      expect(window.location.hash).toBe(hash)
      fireEvent.click(editor)

      expect(service.terminate).toHaveBeenCalledWith()
    }
  )

  it('keeps the editor when the frame gets narrower than a desktop', async () => {
    const { innerWidth } = window
    setup({ data: { id: 'file-1' } })
    await screen.findByText('Editor in the intent')

    window.innerWidth = 500
    fireEvent(window, new Event('resize'))

    // The resize handler of cozy-ui is throttled
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(screen.getByText('Editor in the intent')).toBeInTheDocument()
    window.innerWidth = innerWidth
  })

  it.each([[{}], [null]])('shows an error for the data %p', async data => {
    const onReadyToUse = jest.fn()
    setup({ data, onReadyToUse })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong when opening the file.'
    )
    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })
})
