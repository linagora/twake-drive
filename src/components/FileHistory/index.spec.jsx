import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { format } from 'date-fns'
import React from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import CozyClient, { CozyProvider } from 'cozy-client'
import { useSharingContext } from 'cozy-sharing'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'
import { I18n } from 'twake-i18n'

import FileHistory from '.'
import { setupStore } from 'test/setup'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import { schema } from '@/lib/doctypes'
import enLocale from '@/locales/en.json'

jest.mock('cozy-sharing', () => ({
  useSharingContext: jest.fn()
}))

const DRIVE_PATH = '/drive/drive-id/file/file-id'
const INSTANCE_PATH = '/file/file-id'
const DRIVE_FILE_URL = '/sharings/drives/drive-id/file-id'
const INSTANCE_FILE_URL = '/files/file-id'

const OLDER_VERSION_DATE = '2026-07-26T09:00:00.000Z'
const NEWER_VERSION_DATE = '2026-07-27T09:00:00.000Z'
// 08:30 UTC: older than LATER_UTC_DATE although its string sorts after it
const EARLIER_OFFSET_DATE = '2026-07-27T10:30:00+02:00'
const LATER_UTC_DATE = '2026-07-27T09:00:00Z'

const makeVersion = (id, updatedAt) => ({
  type: 'io.cozy.files.versions',
  id,
  attributes: { size: '1000', updated_at: updatedAt, tags: [] },
  meta: { rev: '1-abc' }
})

const makeFileResponse = ({ versions = [] } = {}) => ({
  data: {
    type: 'io.cozy.files',
    id: 'file-id',
    attributes: {
      type: 'file',
      name: 'report.pdf',
      dir_id: 'dir-id',
      size: '3000',
      updated_at: '2026-07-28T09:00:00.000Z'
    },
    meta: { rev: '3-ghi' },
    relationships: versions.length
      ? {
          old_versions: {
            data: versions.map(({ id, type }) => ({ id, type }))
          }
        }
      : {}
  },
  included: versions
})

const makeInstanceVersion = (id, updatedAt) => ({
  _id: id,
  _rev: '1-abc',
  size: '1000',
  updated_at: updatedAt,
  tags: [],
  relationships: {
    file: { data: { _id: 'file-id', _type: 'io.cozy.files' } }
  }
})

const formatHistoryDate = date => format(new Date(date), 'dd LLLL - HH:mm')

const findRowTexts = () =>
  screen
    .getAllByTestId('history-row-download')
    .map(button => button.closest('li').textContent)

const renderFileHistory = ({
  path,
  fileResponse,
  fetchFile = async () => fileResponse,
  instanceVersions = [],
  deleteVersion = async () => null
}) => {
  const client = new CozyClient({ schema, useCustomStore: true })
  client.getStackClient().setUri('http://test.cloud')
  setupStore({ client })
  const fileUrl = path.startsWith('/drive/')
    ? DRIVE_FILE_URL
    : INSTANCE_FILE_URL
  const fetchJSON = jest
    .spyOn(client.getStackClient(), 'fetchJSON')
    .mockImplementation(async (method, url) => {
      if (method === 'DELETE') {
        return deleteVersion(url)
      }
      if (url.startsWith('/files/downloads')) {
        return { links: { related: '/files/downloads/secret/file' } }
      }
      if (url === fileUrl) {
        return fetchFile()
      }
      if (url === DRIVE_FILE_URL || url === INSTANCE_FILE_URL) {
        throw new Error(`Unexpected request to ${url}`)
      }
      if (url.includes('/_find')) {
        return { docs: instanceVersions, next: false }
      }
      return { data: [] }
    })

  const openHistory = () =>
    render(
      <CozyTheme>
        <CozyProvider client={client}>
          <I18n lang="en" dictRequire={() => enLocale}>
            <BreakpointsProvider>
              <AlertProvider>
                <MemoryRouter
                  future={ROUTER_FUTURE_FLAGS}
                  initialEntries={[path]}
                >
                  <Routes>
                    <Route path="/" element={null} />
                    <Route path="/file/:fileId" element={<FileHistory />} />
                    <Route
                      path="/drive/:driveId/file/:fileId"
                      element={<FileHistory />}
                    />
                  </Routes>
                </MemoryRouter>
              </AlertProvider>
            </BreakpointsProvider>
          </I18n>
        </CozyProvider>
      </CozyTheme>
    )
  const { unmount } = openHistory()

  return { fetchJSON, unmount, openHistory }
}

const countFileFetches = fetchJSON =>
  fetchJSON.mock.calls.filter(([, url]) => url === DRIVE_FILE_URL).length

const hasRequestedVersionsDoctype = fetchJSON =>
  fetchJSON.mock.calls.some(([, url]) =>
    url.includes('/data/io.cozy.files.versions/')
  )

describe('FileHistory', () => {
  beforeEach(() => {
    useSharingContext.mockReturnValue({ hasWriteAccess: () => false })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('lists the old versions of a shared drive file, newest first', async () => {
    renderFileHistory({
      path: '/drive/drive-id/file/file-id',
      fileResponse: makeFileResponse({
        versions: [
          makeVersion('file-id/1-older', OLDER_VERSION_DATE),
          makeVersion('file-id/2-newer', NEWER_VERSION_DATE)
        ]
      })
    })

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(3)
    })
    const [, firstVersionRow, secondVersionRow] = findRowTexts()
    expect(firstVersionRow).toContain(formatHistoryDate(NEWER_VERSION_DATE))
    expect(secondVersionRow).toContain(formatHistoryDate(OLDER_VERSION_DATE))
  })

  it('lists the versions of a shared drive file by instant, whatever their UTC offset', async () => {
    renderFileHistory({
      path: DRIVE_PATH,
      fileResponse: makeFileResponse({
        versions: [
          makeVersion('file-id/1-earlier', EARLIER_OFFSET_DATE),
          makeVersion('file-id/2-later', LATER_UTC_DATE)
        ]
      })
    })

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(3)
    })
    const [, firstVersionRow, secondVersionRow] = findRowTexts()
    expect(firstVersionRow).toContain(formatHistoryDate(LATER_UTC_DATE))
    expect(secondVersionRow).toContain(formatHistoryDate(EARLIER_OFFSET_DATE))
  })

  it('fetches the versions of a shared drive file again each time the history opens', async () => {
    const fetchFile = jest
      .fn()
      .mockResolvedValueOnce(
        makeFileResponse({
          versions: [
            makeVersion('file-id/1-older', OLDER_VERSION_DATE),
            makeVersion('file-id/2-newer', NEWER_VERSION_DATE)
          ]
        })
      )
      .mockResolvedValueOnce(
        makeFileResponse({
          versions: [makeVersion('file-id/1-older', OLDER_VERSION_DATE)]
        })
      )
    const { fetchJSON, unmount, openHistory } = renderFileHistory({
      path: DRIVE_PATH,
      fetchFile
    })
    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(3)
    })
    unmount()

    openHistory()

    expect(screen.queryByText('report.pdf')).toBe(null)
    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
    })
    expect(countFileFetches(fetchJSON)).toBe(2)
  })

  it('closes the history of a shared drive file with an error when the drive does not answer', async () => {
    const fetchFile = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(
        makeFileResponse({
          versions: [makeVersion('file-id/1-older', OLDER_VERSION_DATE)]
        })
      )
    const { unmount, openHistory } = renderFileHistory({
      path: DRIVE_PATH,
      fetchFile
    })

    expect(
      await screen.findByText('The history of this file could not be loaded.')
    ).toBeInTheDocument()
    expect(screen.queryByText('report.pdf')).toBe(null)
    unmount()
    // Failures are dated to the millisecond: the next opening comes later.
    await new Promise(resolve => setTimeout(resolve, 5))

    openHistory()

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
    })
  })

  it('shows only the current version of a shared drive file without old versions', async () => {
    renderFileHistory({
      path: '/drive/drive-id/file/file-id',
      fileResponse: makeFileResponse()
    })

    expect(await screen.findByText('report.pdf')).toBeInTheDocument()
    expect(screen.getAllByTestId('history-row-download')).toHaveLength(1)
  })

  it("does not look for the versions of a shared drive file on the member's instance", async () => {
    const { fetchJSON } = renderFileHistory({
      path: '/drive/drive-id/file/file-id',
      fileResponse: makeFileResponse({
        versions: [makeVersion('file-id/1-older', OLDER_VERSION_DATE)]
      })
    })

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
    })
    expect(hasRequestedVersionsDoctype(fetchJSON)).toBe(false)
  })

  describe('when deleting a version of a shared drive file', () => {
    const deleteVersionAt = async index => {
      fireEvent.click(screen.getAllByTestId('history-row-delete')[index])
      fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    }

    beforeEach(() => {
      useSharingContext.mockReturnValue({ hasWriteAccess: () => true })
    })

    it('removes the deleted version from the history', async () => {
      const { fetchJSON } = renderFileHistory({
        path: '/drive/drive-id/file/file-id',
        fileResponse: makeFileResponse({
          versions: [
            makeVersion('file-id/1-older', OLDER_VERSION_DATE),
            makeVersion('file-id/2-newer', NEWER_VERSION_DATE)
          ]
        })
      })
      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-delete')).toHaveLength(2)
      })

      await deleteVersionAt(0)

      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
      })
      expect(fetchJSON).toHaveBeenCalledWith(
        'DELETE',
        '/sharings/drives/drive-id/file-id/2-newer'
      )
      const [, remainingVersionRow] = findRowTexts()
      expect(remainingVersionRow).toContain(
        formatHistoryDate(OLDER_VERSION_DATE)
      )
    })

    it('shows only the current version once the last version is deleted', async () => {
      renderFileHistory({
        path: '/drive/drive-id/file/file-id',
        fileResponse: makeFileResponse({
          versions: [makeVersion('file-id/1-older', OLDER_VERSION_DATE)]
        })
      })
      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-delete')).toHaveLength(1)
      })

      await deleteVersionAt(0)

      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-download')).toHaveLength(1)
      })
    })

    it('keeps the version listed when it could not be deleted', async () => {
      renderFileHistory({
        path: '/drive/drive-id/file/file-id',
        fileResponse: makeFileResponse({
          versions: [
            makeVersion('file-id/1-older', OLDER_VERSION_DATE),
            makeVersion('file-id/2-newer', NEWER_VERSION_DATE)
          ]
        }),
        deleteVersion: async () => {
          throw new Error('nope')
        }
      })
      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-delete')).toHaveLength(2)
      })

      await deleteVersionAt(0)

      expect(
        await screen.findByText('This version could not be deleted.')
      ).toBeInTheDocument()
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(3)
    })

    it('removes a version that no longer exists from the history without an error', async () => {
      renderFileHistory({
        path: DRIVE_PATH,
        fileResponse: makeFileResponse({
          versions: [
            makeVersion('file-id/1-older', OLDER_VERSION_DATE),
            makeVersion('file-id/2-newer', NEWER_VERSION_DATE)
          ]
        }),
        deleteVersion: async () => {
          throw Object.assign(new Error('Not Found'), { status: 404 })
        }
      })
      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-delete')).toHaveLength(2)
      })

      await deleteVersionAt(0)

      await waitFor(() => {
        expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
      })
      expect(screen.queryByText('This version could not be deleted.')).toBe(
        null
      )
    })
  })

  it('keeps listing the versions of a personal file from the instance', async () => {
    renderFileHistory({
      path: INSTANCE_PATH,
      fileResponse: makeFileResponse(),
      instanceVersions: [
        makeInstanceVersion('file-id/1-older', OLDER_VERSION_DATE)
      ]
    })

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
    })
    const [, versionRow] = findRowTexts()
    expect(versionRow).toContain(formatHistoryDate(OLDER_VERSION_DATE))
  })

  it('lists the versions of a personal file by instant, whatever their UTC offset', async () => {
    renderFileHistory({
      path: INSTANCE_PATH,
      fileResponse: makeFileResponse(),
      // In the string order CouchDB sorts them by
      instanceVersions: [
        makeInstanceVersion('file-id/1-earlier', EARLIER_OFFSET_DATE),
        makeInstanceVersion('file-id/2-later', LATER_UTC_DATE)
      ]
    })

    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(3)
    })
    const [, firstVersionRow, secondVersionRow] = findRowTexts()
    expect(firstVersionRow).toContain(formatHistoryDate(LATER_UTC_DATE))
    expect(secondVersionRow).toContain(formatHistoryDate(EARLIER_OFFSET_DATE))
  })

  // Issue #4335: the download was named "report_undefined.pdf"
  it('names a downloaded old version after the file and the version date', async () => {
    const { fetchJSON } = renderFileHistory({
      path: INSTANCE_PATH,
      fileResponse: makeFileResponse(),
      // No UTC offset, so the expected name holds in every time zone
      instanceVersions: [
        makeInstanceVersion('file-id/1-older', '2026-07-05T09:05:00')
      ]
    })
    await waitFor(() => {
      expect(screen.getAllByTestId('history-row-download')).toHaveLength(2)
    })

    fireEvent.click(screen.getAllByTestId('history-row-download')[1])

    const downloadUrl = fetchJSON.mock.calls
      .map(([, url]) => url)
      .find(url => url.startsWith('/files/downloads'))
    const sentName = new URL(downloadUrl, 'http://test.cloud').searchParams.get(
      'Filename'
    )
    // cozy-client encodes the name twice; the stack decodes it twice
    expect(decodeURIComponent(sentName)).toBe('report_05 July - 09h05.pdf')
  })
})
