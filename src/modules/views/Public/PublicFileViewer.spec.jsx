import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import flag from 'cozy-flags'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'

import { PublicFileViewer } from './PublicFileViewer'
import { TestI18n } from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

const mockViewer = jest.fn(() => <div>Viewer</div>)
jest.mock('@/modules/viewer/DriveFileViewer', () => ({
  DriveFileViewer: props => mockViewer(props)
}))
const mockFilesQuery = jest.fn()
jest.mock('@/modules/views/Public/usePublicFilesQuery', () => ({
  __esModule: true,
  default: () => mockFilesQuery()
}))
jest.mock('@/modules/viewer/usePublicPdfWriteAccess', () => ({
  usePublicPdfWriteAccess: () => ({ canWrite: false })
}))
// A shared link cannot read the app catalogue
jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: () => ({ apps: [], loaded: false, failed: true })
}))
jest.mock('@/components/useHead', () => jest.fn())
jest.mock('@/hooks', () => ({ useCurrentFolderId: () => 'folder-id' }))

// Review of linagora/twake-drive#4752: the arrows of a public folder skip the
// pointers, as those of the signed-in viewer do
describe('PublicFileViewer with a pointer in the folder', () => {
  const [before, after, plan] = ['a', 'b', 'plan'].map(i =>
    generateFile({ i, type: 'file' })
  )
  const legacyDocs = {
    ...plan,
    name: 'plan.docs-note',
    mime: 'application/vnd.twake.docs',
    metadata: { externalId: 'd1' }
  }
  const protectedDocs = {
    ...legacyDocs,
    _type: 'io.cozy.files',
    pointer: { externalId: '20288689-db7a-4f26-80ae-9362779a4d5f' }
  }
  // The next page stays on its way for the length of a test
  const fetchMore = jest.fn(() => new Promise(() => {}))

  const openFile = async (file, data) => {
    mockFilesQuery.mockReturnValue({ data, hasMore: true, fetchMore })
    // Lets a page requested on arrival settle before the assertions
    await act(async () => {
      render(
        <CozyTheme>
          <TestI18n>
            <BreakpointsProvider>
              <MemoryRouter
                future={ROUTER_FUTURE_FLAGS}
                initialEntries={[`/folder/folder-id/file/${file.id}`]}
              >
                <Routes>
                  <Route
                    path="/folder/:folderId/file/:fileId"
                    element={<PublicFileViewer />}
                  />
                </Routes>
              </MemoryRouter>
            </BreakpointsProvider>
          </TestI18n>
        </CozyTheme>
      )
    })
  }

  beforeEach(() => {
    jest.clearAllMocks()
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
  })

  afterEach(() => {
    flag.mockImplementation(() => false)
  })

  it.each([
    ['protected', protectedDocs],
    ['legacy Docs', legacyDocs]
  ])('keeps a %s pointer out of the arrows', async (_, pointer) => {
    await openFile(before, [before, pointer, after])

    expect(mockViewer).toHaveBeenLastCalledWith(
      expect.objectContaining({ files: [before, after], currentIndex: 0 })
    )
  })

  it('loads the next page from the last file the arrows reach', async () => {
    await openFile(after, [before, after, protectedDocs])

    expect(fetchMore).toHaveBeenCalled()
  })

  it.each([
    ['protected', protectedDocs, 'This file is not available'],
    [
      'legacy Docs',
      legacyDocs,
      'This document opens in Twake Docs, with a Twake Workplace account.'
    ]
  ])(
    'says why a %s pointer opened by its URL is not shown',
    async (_, pointer, message) => {
      await openFile(pointer, [before, pointer, after])

      expect(screen.getByRole('dialog')).toHaveTextContent(message)
      expect(screen.queryByText('Viewer')).toBe(null)
    }
  )
})
