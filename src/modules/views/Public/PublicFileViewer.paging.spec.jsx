import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import { CozyProvider, createMockClient } from 'cozy-client'

import { PublicFileViewer } from './PublicFileViewer'
import { generateFile } from 'test/generate'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('@/components/useHead', () => jest.fn())
jest.mock('@/modules/viewer/usePublicPdfWriteAccess', () => ({
  usePublicPdfWriteAccess: () => ({ canWrite: false })
}))
jest.mock('@/modules/viewer/DriveFileViewer', () => ({
  DriveFileViewer: ({ files, currentIndex, onChangeRequest }) => (
    <>
      <h1>{files[currentIndex].name}</h1>
      {files.map(file => (
        <button key={file._id} onClick={() => onChangeRequest(file)}>
          {file.name}
        </button>
      ))}
    </>
  )
}))

// Goal: in a public folder, a failed next page is not requested again until
// the visitor moves to another file
describe('PublicFileViewer when the next page fails to load', () => {
  const [first, last, beyond] = [0, 1, 2].map(i => generateFile({ i }))
  let nextPageRequests

  // Each next page waits for the test to answer it, so a request sent in a loop
  // is counted instead of keeping `act` busy
  const statById = (_folderId, { 'page[cursor]': cursor }) => {
    if (!cursor) {
      return Promise.resolve({
        included: [first, last],
        links: { next: '/files/folder-id?page[cursor]=next-page' }
      })
    }
    return new Promise((resolve, reject) => {
      nextPageRequests.push({ resolve, reject })
    })
  }

  const failNextPage = () =>
    act(async () => nextPageRequests.at(-1).reject(new Error('Bad Gateway')))

  const openFile = async file => {
    const client = createMockClient({})
    client.collection = () => ({ statById })
    await act(async () => {
      render(
        <CozyProvider client={client}>
          <MemoryRouter
            future={ROUTER_FUTURE_FLAGS}
            initialEntries={[`/folder/folder-id/file/${file._id}`]}
          >
            <Routes>
              <Route
                path="folder/:folderId"
                element={
                  <>
                    <p>Folder</p>
                    <Outlet />
                  </>
                }
              >
                <Route path="file/:fileId" element={<PublicFileViewer />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </CozyProvider>
      )
    })
  }

  // The backdrop of the loader is hidden from the accessibility tree
  const findLoader = () => screen.queryByRole('progressbar', { hidden: true })

  const showFile = file =>
    fireEvent.click(screen.getByRole('button', { name: file.name }))

  beforeEach(() => {
    nextPageRequests = []
  })

  it('requests it once while the same file is shown', async () => {
    await openFile(last)

    await failNextPage()

    expect(nextPageRequests).toHaveLength(1)
    expect(screen.getByRole('heading')).toHaveTextContent(last.name)
  })

  it('requests it again when the visitor comes back from another file', async () => {
    await openFile(last)
    await failNextPage()

    showFile(first)
    expect(nextPageRequests).toHaveLength(1)
    showFile(last)
    expect(nextPageRequests).toHaveLength(2)
    await act(async () =>
      nextPageRequests[1].resolve({ included: [beyond], links: {} })
    )

    expect(
      screen.getByRole('button', { name: beyond.name })
    ).toBeInTheDocument()
  })

  it('goes back to the folder when that page was to hold the file opened by its link', async () => {
    await openFile(beyond)
    expect(findLoader()).toBeInTheDocument()

    await failNextPage()

    expect(nextPageRequests).toHaveLength(1)
    expect(findLoader()).toBe(null)
    expect(screen.getByText('Folder')).toBeInTheDocument()
  })
})
