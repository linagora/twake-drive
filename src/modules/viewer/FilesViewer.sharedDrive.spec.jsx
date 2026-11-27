import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Route, Routes } from 'react-router-dom'

import CozyClient, { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import FilesViewer from './FilesViewer'
import AppLike from 'test/components/AppLike'

import { useCurrentFileId } from '@/hooks'
import { buildSharedDriveFileOrFolderByIdQuery } from '@/queries'

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('@/hooks', () => ({
  ...jest.requireActual('@/hooks'),
  useCurrentFileId: jest.fn()
}))

jest.mock('cozy-viewer', () => {
  const { extractChildrenCompByName } = jest.requireActual(
    'cozy-viewer/dist/Footer/helpers'
  )
  const { useExtendI18n } = jest.requireActual('twake-i18n')
  const { locales } = jest.requireActual('cozy-viewer/dist/locales')
  const withFileUrl = jest.requireActual(
    'cozy-viewer/dist/hoc/withFileUrl'
  ).default
  const PdfContent = withFileUrl(({ url }) => <output>{url}</output>)
  return {
    ...jest.requireActual('cozy-viewer'),
    __esModule: true,
    SharingButton: () => null,
    ForwardOrDownloadButton: () => null,
    default: function Viewer({ files, currentIndex, children }) {
      useExtendI18n(locales)
      const file = files[currentIndex]
      return (
        <>
          <PdfContent file={file} />
          {extractChildrenCompByName({
            children,
            name: 'FooterActionButtons',
            file
          })}
        </>
      )
    }
  }
})

it.each([false, true])(
  'opens a shared PDF, warm cache: %s',
  async isWarmCache => {
    const file = {
      id: 'report',
      _id: 'report',
      _type: 'io.cozy.files',
      name: 'report.pdf',
      mime: 'application/pdf',
      dir_id: 'remote-parent'
    }
    const client = new CozyClient({ uri: 'https://bob.example' })
    client.stackClient.fetchJSON = jest.fn(async (method, path) => {
      if (path.includes('io.cozy.files.settings')) {
        return { rows: [], total_rows: 0 }
      }
      if (method !== 'GET' || path !== '/sharings/drives/team/report') {
        throw new Error('File is inaccessible outside its shared drive')
      }
      return {
        data: {
          id: file.id,
          type: file._type,
          attributes: { name: file.name, mime: file.mime, dir_id: file.dir_id }
        }
      }
    })
    const query = buildSharedDriveFileOrFolderByIdQuery({
      fileId: 'report',
      driveId: 'team'
    })
    if (isWarmCache) {
      await client.query(query.definition(), query.options)
      expect(
        await client.query(query.definition(), query.options)
      ).toBeUndefined()
    }
    client.collection = (doctype, options) => ({
      getDownloadLinkById: id =>
        Promise.resolve(`content:${options?.driveId}:${id}`)
    })
    useCurrentFileId.mockReturnValue('report')
    useQuery.mockReturnValue({ data: [] })
    flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
    const viewerPath = '/shareddrive/team/folder/remote-parent/file/report'
    window.location.hash = `#${viewerPath}`

    render(
      <AppLike
        client={client}
        sharingContextValue={{
          allLoaded: true,
          hasWriteAccess: (id, driveId) => driveId === 'team'
        }}
      >
        <Routes>
          <Route
            path="/shareddrive/:driveId/folder/:folderId/file/:fileId"
            element={
              <FilesViewer
                files={[]}
                filesQuery={{ data: [], hasMore: false }}
                onClose={() => {
                  throw new Error('Viewer closed')
                }}
              />
            }
          />
          <Route path="/pdf/:driveId/:fileId" element={<span>Editor</span>} />
        </Routes>
      </AppLike>
    )

    expect(await screen.findByText('content:team:report')).toBeInTheDocument()
    expect(
      client.stackClient.fetchJSON.mock.calls.filter(
        ([, path]) => path === '/sharings/drives/team/report'
      )
    ).toHaveLength(1)
    expect(window.location.hash).toBe(`#${viewerPath}`)
    fireEvent.click(screen.getByTestId('pdf-edit-button'))
    expect(screen.getByText('Editor')).toBeInTheDocument()
    const [path, search] = window.location.hash.slice(1).split('?')
    expect(path).toBe('/pdf/team/report')
    expect(new URLSearchParams(search).get('redirectLink')).toBe(
      `drive#${viewerPath}`
    )
  }
)
