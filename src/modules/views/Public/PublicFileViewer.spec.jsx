import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import { fetchOwn } from 'cozy-client/dist/models/permission'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { PublicFileViewer } from './PublicFileViewer'
import usePublicFilesQuery from './usePublicFilesQuery'
import AppLike from 'test/components/AppLike'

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
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ fileId: 'notes' })
}))
jest.mock('./usePublicFilesQuery', () => jest.fn())

describe('PublicFileViewer (#4526)', () => {
  it('hides the empty document type and summary of a file in a read-only folder link', async () => {
    jest.spyOn(console, 'error').mockImplementation()
    jest.spyOn(console, 'warn').mockImplementation()
    fetchOwn.mockResolvedValue([
      { type: 'io.cozy.files', values: ['folder'], verbs: ['GET'] }
    ])
    useBreakpoints.mockReturnValue({ isDesktop: true, isMobile: false })
    usePublicFilesQuery.mockReturnValue({
      data: [
        {
          _id: 'notes',
          id: 'notes',
          dir_id: 'folder',
          type: 'file',
          name: 'notes.txt',
          class: 'text',
          mime: 'text/plain',
          size: '34',
          metadata: {}
        }
      ],
      hasMore: false
    })

    render(
      <AppLike client={createMockClient({})}>
        <PublicFileViewer />
      </AppLike>
    )

    expect(await screen.findByText('Format')).toBeInTheDocument()
    expect(screen.queryByText('Document type')).toBe(null)
    expect(screen.queryByText('Summary')).toBe(null)
  })
})
