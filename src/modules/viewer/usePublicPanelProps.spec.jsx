import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import { fetchOwn } from 'cozy-client/dist/models/permission'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import AppLike from 'test/components/AppLike'

import LightFileViewer from '@/modules/public/LightFileViewer'
import { removeNonASCII } from '@/modules/views/testUtils'

jest.mock('cozy-intent', () => ({
  WebviewIntentProvider: ({ children }) => children,
  useWebviewIntent: () => ({ call: () => {} })
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  __esModule: true,
  default: jest.fn()
}))
jest.mock('cozy-client/dist/models/permission', () => ({
  ...jest.requireActual('cozy-client/dist/models/permission'),
  fetchOwn: jest.fn(),
  isDocumentReadOnly: jest.fn().mockResolvedValue(true)
}))

const file = {
  _id: 'notes',
  id: 'notes',
  type: 'file',
  name: 'notes.txt',
  class: 'text',
  mime: 'text/plain',
  size: '34',
  metadata: {}
}

const setup = async ({ verbs, metadata = {} }) => {
  const permissions = Promise.resolve([
    { type: 'io.cozy.files', values: ['notes'], verbs }
  ])
  fetchOwn.mockReturnValue(permissions)
  useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
  render(
    <AppLike client={createMockClient({})}>
      <LightFileViewer files={[{ ...file, metadata }]} isPublic />
    </AppLike>
  )
  await screen.findByText('Format')
}

describe('details panel of a public link (#4526)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation()
    jest.spyOn(console, 'warn').mockImplementation()
  })

  it('hides the empty document type and summary on a read-only link', async () => {
    await setup({ verbs: ['GET'] })

    expect(screen.queryByText('Document type')).toBe(null)
    expect(screen.queryByText('Summary')).toBe(null)
  })

  it('shows the saved document type and summary on a read-only link', async () => {
    await setup({
      verbs: ['GET'],
      metadata: {
        qualification: { label: 'water_invoice', purpose: 'invoice' },
        description: 'A short summary written by the owner.'
      }
    })

    // MidEllipsis splits the label and wraps it in invisible characters
    expect(removeNonASCII(document.body.textContent)).toContain('Water invoice')
    expect(
      screen.getByText('A short summary written by the owner.')
    ).toBeInTheDocument()
  })

  it('keeps the empty document type and summary on an editable link', async () => {
    await setup({ verbs: ['ALL'] })

    expect(await screen.findByText('Document type')).toBeInTheDocument()
    expect(screen.getByText('Summary')).toBeInTheDocument()
  })
})
