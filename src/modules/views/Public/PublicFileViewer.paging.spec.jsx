import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import { createMockClient } from 'cozy-client'

import { PublicFileViewer } from './PublicFileViewer'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import enLocale from '@/locales/en.json'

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
    window.location.hash = `#/folder/folder-id/file/${file._id}`
    await act(async () => {
      render(
        <AppLike client={client}>
          <Routes>
            <Route path="folder/:folderId">
              <Route index element={<p>Folder</p>} />
              <Route path="file/:fileId" element={<PublicFileViewer />} />
            </Route>
          </Routes>
        </AppLike>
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
    expect(screen.queryByRole('alert')).toBe(null)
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

  it('goes back to the folder with an alert when the file to open is not loaded yet', async () => {
    await openFile(beyond)
    expect(findLoader()).toBeInTheDocument()

    await failNextPage()

    expect(nextPageRequests).toHaveLength(1)
    expect(findLoader()).toBe(null)
    expect(screen.getByText('Folder')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      enLocale.error.open_file
    )
  })
})
