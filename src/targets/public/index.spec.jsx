import { act, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Outlet } from 'react-router-dom'

import CozyClient, { CozyProvider, models } from 'cozy-client'
import flag from 'cozy-flags'
import getSharedDocument from 'cozy-sharing/dist/getSharedDocument'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'
import { I18n } from 'twake-i18n'

import { replaceLocation } from '@/hooks/helpers'

jest.mock('react-dom/client', () => {
  const actual = jest.requireActual('react-dom/client')
  return { ...actual, createRoot: jest.fn(actual.createRoot) }
})

jest.mock('cozy-client', () => {
  const actual = jest.requireActual('cozy-client')
  return {
    ...actual,
    __esModule: true,
    default: Object.assign(jest.fn(), actual.default)
  }
})
jest.mock('cozy-sharing/dist/getSharedDocument', () => jest.fn())
jest.mock(
  '@/components/App/App',
  () =>
    ({ client, lang, polyglot, children }) => (
      <CozyProvider client={client}>
        <I18n lang={lang} polyglot={polyglot}>
          <CozyTheme ignoreCozySettings>
            <BreakpointsProvider>{children}</BreakpointsProvider>
          </CozyTheme>
        </I18n>
      </CozyProvider>
    )
)
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))
jest.mock('@/lib/pdfjsWorker', () => ({}))
jest.mock('@/lib/registerClientPlugins', () => jest.fn())
jest.mock('@/modules/public/PublicLayout', () => () => <Outlet />)
jest.mock('@/modules/public/LightFileViewer', () => () => (
  <div>File preview</div>
))
jest.mock('@/modules/views/OnlyOffice', () => () => <div>Office editor</div>)
jest.mock('@/store/configureStore', () => jest.fn())
jest.mock('react-pdf', () => ({}))

const openPublicFile = async (file, { protectionEnabled = true } = {}) => {
  flag.mockImplementation(
    name =>
      (protectionEnabled &&
        ['drive.docs-v2.enabled', 'drive.grist-v2.enabled'].includes(name)) ||
      name === 'drive.office.enabled' ||
      name === 'drive.office.touchScreen.enabled'
  )
  const root = document.createElement('div')
  root.setAttribute('role', 'application')
  root.dataset.cozy = JSON.stringify({ domain: 'drive.example', locale: 'en' })
  document.body.append(root)
  getSharedDocument.mockResolvedValue({ id: file.id, isReadOnly: true })
  CozyClient.mockReturnValue({
    collection: () => ({ get: async () => ({ data: file }) }),
    getStackClient: () => ({
      collection: () => ({
        fetchURL: async () => ({
          data: {
            note_id: file.id,
            subdomain: 'flat',
            protocol: 'https',
            instance: 'alice.example',
            sharecode: 'public-note-code'
          }
        })
      })
    })
  })
  await act(async () => document.dispatchEvent(new Event('DOMContentLoaded')))
  // init ends either by rendering a root or by redirecting to a note: count both
  const initRuns = () =>
    createRoot.mock.calls.length + replaceLocation.mock.calls.length
  await waitFor(() => expect(initRuns()).toBeGreaterThan(0))
  expect(initRuns()).toBe(1)
}

const gristPointer = {
  id: 'public-pointer',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Budget.grist',
  mime: 'application/vnd.twake.grist',
  pointer: { externalId: 'budget' }
}

describe('public file entry point', () => {
  beforeAll(async () => {
    // The entry point listens for DOMContentLoaded when it is imported. jsdom fires
    // the page's own DOMContentLoaded after the file loads, so wait for the window's
    // load (which comes after it) before importing: otherwise the import also gets
    // that event and init runs twice per test.
    if (document.readyState !== 'complete') {
      await new Promise(resolve =>
        window.addEventListener('load', resolve, { once: true })
      )
    }
    await import('./index')
  })

  beforeEach(() => {
    createRoot.mockClear()
    replaceLocation.mockClear()
  })

  afterEach(() => {
    act(() => {
      for (const { value: root } of createRoot.mock.results) root.unmount()
    })
    jest.restoreAllMocks()
    document.querySelector('[role=application]')?.remove()
    window.history.replaceState(null, '', '/')
  })

  it('shows a protected file as unavailable without classifying it as a note', async () => {
    const classifyNote = jest.spyOn(models.file, 'isNote')

    await openPublicFile(gristPointer)

    expect(screen.queryByText('This file is not available')).toBeInTheDocument()
    expect(screen.queryByText('File preview')).toBe(null)
    expect(classifyNote).not.toHaveBeenCalled()
  })

  it('keeps the existing preview when protection is off', async () => {
    await openPublicFile(gristPointer, { protectionEnabled: false })

    expect(screen.queryByText('File preview')).toBeInTheDocument()
    expect(screen.queryByTestId('pointer-unavailable')).toBe(null)
  })

  it('redirects an ordinary public note to Notes', async () => {
    await openPublicFile({
      id: 'note',
      type: 'file',
      name: 'Plan.cozy-note',
      metadata: { title: 'Plan', version: 1 }
    })

    expect(replaceLocation).toHaveBeenCalledWith(
      'https://alice-notes.example/?id=note&sharecode=public-note-code#/'
    )
  })

  it('routes an ordinary public Office document to its editor', async () => {
    await openPublicFile({
      id: 'doc',
      type: 'file',
      name: 'Agenda.docx',
      class: 'text',
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    })

    expect(screen.queryByText('Office editor')).toBeInTheDocument()
    expect(window.location.hash).toBe('#/onlyoffice/doc')
  })
})
