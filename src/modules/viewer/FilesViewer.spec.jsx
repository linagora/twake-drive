import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Outlet, Route, Routes, useNavigate } from 'react-router-dom'

import CozyClient, { useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { getPanelBlocksSpecs } from 'cozy-viewer/dist/Panel/getPanelBlocks'

import FilesViewer from './FilesViewer'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { useCurrentFileId } from '@/hooks'
import { replaceLocation } from '@/hooks/helpers'

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('lib/logger', () => ({
  error: jest.fn(),
  warn: jest.fn()
}))

jest.mock('hooks')
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))

jest.mock('@/components/FilesRealTimeQueries', () => ({
  ...jest.requireActual('@/components/FilesRealTimeQueries'),
  ensureFileHasPath: jest.fn().mockImplementation(file => Promise.resolve(file))
}))

const mockUsePointerApps = jest.fn(() => ({
  apps: [],
  loaded: true,
  failed: false
}))
jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: () => mockUsePointerApps()
}))

const mockViewer = jest.fn(() => <div>Viewer</div>)

jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: props => mockViewer(props)
}))

const sleep = duration => new Promise(resolve => setTimeout(resolve, duration))

describe('FilesViewer', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUsePointerApps.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
  })

  const setup = ({
    fileId = 'file-foobar0',
    nbFiles = 3,
    totalCount,
    client = new CozyClient({}),
    useQueryResultAttributes,
    viewerProps
  } = {}) => {
    const filesFixture = Array(nbFiles)
      .fill(null)
      .map((x, i) => generateFile({ i, type: 'file' }))
    const mockedUseQueryReturnedValues = {
      data: filesFixture,
      count: totalCount || filesFixture.length,
      fetchMore: jest.fn().mockImplementation(() => {
        throw new Error('Fetch more should not be called')
      }),
      ...useQueryResultAttributes
    }
    useQuery.mockReturnValue(mockedUseQueryReturnedValues)

    useCurrentFileId.mockReturnValue(fileId)

    return render(
      <AppLike client={client}>
        <FilesViewer
          files={filesFixture}
          filesQuery={mockedUseQueryReturnedValues}
          viewerProps={viewerProps}
        />
      </AppLike>
    )
  }

  it('should render a Viewer', async () => {
    setup()

    const viewer = await screen.findByText('Viewer')
    expect(viewer).toBeInTheDocument()
  })

  // Review of linagora/twake-drive#4752: one failed page must not leave the
  // next files out of reach of the arrows
  it('retries a failed page when the user moves to another file', async () => {
    const files = [0, 1, 2].map(i => generateFile({ i, type: 'file' }))
    const fetchMore = jest
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValue()
    const filesQuery = { data: files, count: 6, hasMore: true, fetchMore }
    useQuery.mockReturnValue(filesQuery)
    const client = new CozyClient({})
    const viewer = () => (
      <AppLike client={client}>
        <FilesViewer files={files} filesQuery={filesQuery} />
      </AppLike>
    )
    useCurrentFileId.mockReturnValue(files[2].id)
    let rerender
    await act(async () => {
      rerender = render(viewer()).rerender
    })
    // The failure alone does not start a loop of requests
    expect(fetchMore).toHaveBeenCalledTimes(1)

    useCurrentFileId.mockReturnValue(files[1].id)
    await act(async () => {
      rerender(
        <AppLike client={client}>
          <FilesViewer
            files={files}
            filesQuery={filesQuery}
            onChange={jest.fn()}
          />
        </AppLike>
      )
    })

    expect(fetchMore).toHaveBeenCalledTimes(2)
  })

  describe('on a pointer file', () => {
    const boards = {
      slug: 'boards',
      client_url_flag: 'boards.client-url',
      pointers: [
        { mime: 'application/vnd.example.board', open: '/b/{externalId}/' }
      ]
    }
    const pointer = {
      ...generateFile({ i: 'pointer', type: 'file' }),
      mime: 'application/vnd.example.board',
      metadata: { externalId: 'b1' }
    }

    const competingApp = {
      slug: 'other',
      pointers: [{ mime: pointer.mime }]
    }

    beforeEach(() => {
      flag.mockImplementation(name =>
        name === 'boards.client-url' ? 'https://boards.example' : false
      )
    })

    afterEach(() => {
      flag.mockImplementation(() => false)
    })

    const renderPointer = async (file = pointer) => {
      useQuery.mockReturnValue({ data: [file], count: 1 })
      useCurrentFileId.mockReturnValue(file.id)
      // Lets the viewer settle its fetches before the assertions
      await act(async () => {
        render(
          <AppLike client={new CozyClient({})}>
            <FilesViewer
              files={[file]}
              filesQuery={{ data: [file], count: 1 }}
            />
          </AppLike>
        )
      })
    }

    it('opens the pointer in its app instead of the viewer', async () => {
      mockUsePointerApps.mockReturnValue({
        apps: [boards],
        loaded: true,
        failed: false
      })

      await renderPointer()

      expect(replaceLocation).toHaveBeenCalledWith(
        'https://boards.example/b/b1/'
      )
      expect(screen.queryByText('Viewer')).toBe(null)
    })

    it.each([undefined, { externalId: 'ordinary-id' }])(
      'reports a protected Grist pointer as unavailable with ordinary metadata %p',
      async metadata => {
        const mime = 'application/vnd.twake.grist'
        flag.mockImplementation(name =>
          name === 'boards.client-url'
            ? 'https://boards.example'
            : ['drive.docs-v2.enabled', 'drive.grist-v2.enabled'].includes(name)
        )
        mockUsePointerApps.mockReturnValue({
          apps: [
            { ...boards, pointers: [{ mime, open: '/doc/{externalId}' }] }
          ],
          loaded: true,
          failed: false
        })

        await renderPointer({
          ...pointer,
          _type: 'io.cozy.files',
          mime,
          pointer: { externalId: 'protected-id' },
          metadata
        })

        expect(screen.getByRole('dialog')).toHaveTextContent(
          'This file is not available'
        )
        expect(screen.queryByText('Viewer')).toBe(null)
        expect(replaceLocation).not.toHaveBeenCalled()
      }
    )

    it.each([false, true])(
      'keeps a nested action open when the claim is ambiguous: %s',
      async ambiguous => {
        mockUsePointerApps.mockReturnValue({
          apps: ambiguous ? [boards, competingApp] : [boards],
          loaded: true,
          failed: false
        })
        useCurrentFileId.mockReturnValue(pointer.id)
        useQuery.mockReturnValue({ data: [pointer], count: 1 })
        window.location.hash = `#/folder/root/file/${pointer.id}/v/share`
        await act(async () => {
          render(
            <AppLike client={new CozyClient({})}>
              <Routes>
                <Route
                  path="/folder/:folderId/file/:fileId"
                  element={
                    <>
                      <FilesViewer
                        files={[pointer]}
                        filesQuery={{ data: [pointer], count: 1 }}
                      />
                      <Outlet />
                    </>
                  }
                >
                  <Route
                    path="v/share"
                    element={<div role="dialog">Share</div>}
                  />
                </Route>
              </Routes>
            </AppLike>
          )
        })

        expect(screen.getByRole('dialog')).toBeInTheDocument()
        const viewer = screen.queryByText('Viewer')
        if (ambiguous) expect(viewer).toBe(null)
        else expect(viewer).toBeInTheDocument()
        expect(replaceLocation).not.toHaveBeenCalled()
      }
    )

    it('keeps a nested action available without exposing the protected pointer in the sharing panel', async () => {
      flag.mockImplementation(name =>
        ['drive.docs-v2.enabled', 'drive.grist-v2.enabled'].includes(name)
      )
      const file = {
        ...pointer,
        mime: 'application/vnd.twake.docs',
        pointer: { externalId: '20288689-db7a-4f26-80ae-9362779a4d5f' }
      }
      useCurrentFileId.mockReturnValue(file.id)
      window.location.hash = `#/folder/root/file/${file.id}/v/info`

      render(
        <AppLike client={new CozyClient({})}>
          <Routes>
            <Route
              path="/folder/:folderId/file/:fileId"
              element={
                <>
                  <FilesViewer files={[file]} filesQuery={{ data: [file] }} />
                  <Outlet />
                </>
              }
            >
              <Route path="v/info" element={<div>Nested action</div>} />
            </Route>
          </Routes>
        </AppLike>
      )

      expect(await screen.findByText('Nested action')).toBeInTheDocument()
      expect(await screen.findByText('Viewer')).toBeInTheDocument()
      const { componentsProps } = mockViewer.mock.lastCall[0]
      expect(
        getPanelBlocksSpecs(false, componentsProps.panel).sharing.condition()
      ).toBe(false)
      expect(getPanelBlocksSpecs(false).sharing.condition()).toBe(true)
    })

    it('keeps the pointers out of the arrows of the viewer', async () => {
      const [before, after] = ['before', 'after'].map(i =>
        generateFile({ i, type: 'file' })
      )
      const files = [before, pointer, after]
      mockUsePointerApps.mockReturnValue({
        apps: [boards],
        loaded: true,
        failed: false
      })
      useQuery.mockReturnValue({ data: files, count: 3 })
      useCurrentFileId.mockReturnValue(before.id)

      await act(async () => {
        render(
          <AppLike client={new CozyClient({})}>
            <FilesViewer files={files} filesQuery={{ data: files, count: 3 }} />
          </AppLike>
        )
      })

      expect(mockViewer).toHaveBeenLastCalledWith(
        expect.objectContaining({ files: [before, after], currentIndex: 0 })
      )
      expect(replaceLocation).not.toHaveBeenCalled()
    })

    it.each([false, true])(
      'navigates across a page of pointers (ambiguous: %s)',
      async ambiguous => {
        const [first, last] = ['first', 'last'].map(i => ({
          ...generateFile({ i, updated_at: '2026-01-01T00:00:00Z' }),
          created_at: '2026-01-01T00:00:00Z'
        }))
        const pointers = Array.from({ length: 10 }, (_, i) => ({
          ...pointer,
          id: `pointer-${i}`,
          _id: `pointer-${i}`
        }))
        const pages = [
          [first, ...pointers.slice(0, 5)],
          pointers.slice(5),
          [last]
        ]
        mockUsePointerApps.mockReturnValue({
          apps: ambiguous ? [boards, competingApp] : [boards],
          loaded: true,
          failed: false
        })
        useCurrentFileId.mockImplementation(
          jest.requireActual('@/hooks').useCurrentFileId
        )
        useQuery.mockReturnValue({ data: [], fetchStatus: 'loaded' })
        const PaginatedViewer = () => {
          const navigate = useNavigate()
          const [page, setPage] = React.useState(0)
          const fetchMore = React.useCallback(() => setPage(n => n + 1), [])
          const files = pages.slice(0, page + 1).flat()
          return (
            <FilesViewer
              files={files}
              filesQuery={{
                data: files,
                hasMore: page < pages.length - 1,
                fetchMore
              }}
              onChange={id => navigate(`/file/${id}`)}
            />
          )
        }
        window.location.hash = `#/file/${first.id}`
        const ActualViewer = jest.requireActual('cozy-viewer').default
        await mockViewer.withImplementation(
          props => <ActualViewer {...props} />,
          async () => {
            await act(async () => {
              render(
                <AppLike client={new CozyClient({})}>
                  <Routes>
                    <Route path="/file/:fileId" element={<PaginatedViewer />} />
                  </Routes>
                </AppLike>
              )
            })
            fireEvent.keyUp(document, { key: 'ArrowRight', keyCode: 39 })
            expect(window.location.hash).toBe(`#/file/${last.id}`)
          }
        )
      }
    )

    it('shows a pointer like any file when Drive knows no pointer, as with drive.docs-v2.enabled off', async () => {
      const before = generateFile({ i: 'before', type: 'file' })
      const files = [before, pointer]
      mockUsePointerApps.mockReturnValue({
        apps: [],
        loaded: true,
        failed: false
      })
      useQuery.mockReturnValue({ data: files, count: 2 })
      useCurrentFileId.mockReturnValue(pointer.id)

      await act(async () => {
        render(
          <AppLike client={new CozyClient({})}>
            <FilesViewer files={files} filesQuery={{ data: files, count: 2 }} />
          </AppLike>
        )
      })

      expect(replaceLocation).not.toHaveBeenCalled()
      expect(mockViewer).toHaveBeenLastCalledWith(
        expect.objectContaining({ files, currentIndex: 1 })
      )
    })

    it('waits for the apps before showing a file that may be a pointer', async () => {
      mockUsePointerApps.mockReturnValue({
        apps: [],
        loaded: false,
        failed: false
      })

      await renderPointer()

      expect(replaceLocation).not.toHaveBeenCalled()
      expect(screen.queryByText('Viewer')).toBe(null)
    })
  })

  it('forwards disabled sharing actions to the viewer', async () => {
    setup({
      viewerProps: {
        panel: {
          sharing: { disabled: true }
        }
      }
    })

    await screen.findByText('Viewer')

    expect(mockViewer).toHaveBeenCalledWith(
      expect.objectContaining({
        componentsProps: expect.objectContaining({
          panel: {
            sharing: { disabled: true }
          },
          sharingActions: {
            disabled: true
          }
        })
      })
    )
  })

  it('keeps its toolbar props when given more', async () => {
    const onFilePathClick = jest.fn()
    setup({ viewerProps: { toolbarProps: { onFilePathClick } } })

    await screen.findByText('Viewer')

    expect(mockViewer).toHaveBeenCalledWith(
      expect.objectContaining({
        componentsProps: expect.objectContaining({
          toolbarProps: expect.objectContaining({
            showFilePath: true,
            onFilePathClick
          })
        })
      })
    )
  })

  it('should fetch the file if necessary', async () => {
    const client = new CozyClient({})
    client.fetchQueryAndGetFromState = jest.fn().mockResolvedValue({
      data: generateFile({ i: '51' })
    })

    setup({
      client,
      nbFiles: 50,
      totalCount: 100,
      fileId: 'file-foobar51'
    })

    const viewer = await screen.findByText('Viewer')
    expect(viewer).toBeInTheDocument()
    expect(client.fetchQueryAndGetFromState).toHaveBeenCalledWith({
      definition: expect.objectContaining({
        id: 'file-foobar51',
        doctype: 'io.cozy.files'
      }),
      options: expect.objectContaining({ as: 'io.cozy.files/file-foobar51' })
    })
  })

  it('should call ensureFileHasPath when fetching file', async () => {
    const client = new CozyClient({})
    const fileData = generateFile({ i: '51' })
    const fileWithPath = { ...fileData, path: '/test/path' }

    client.fetchQueryAndGetFromState = jest.fn().mockResolvedValue({
      data: fileData
    })

    const { ensureFileHasPath } = require('@/components/FilesRealTimeQueries')
    ensureFileHasPath.mockResolvedValue(fileWithPath)

    setup({
      client,
      nbFiles: 50,
      totalCount: 100,
      fileId: 'file-foobar51'
    })

    const viewer = await screen.findByText('Viewer')
    expect(viewer).toBeInTheDocument()
    expect(ensureFileHasPath).toHaveBeenCalledWith(fileData, client)
    expect(client.fetchQueryAndGetFromState).toHaveBeenCalledWith({
      definition: expect.objectContaining({
        id: 'file-foobar51',
        doctype: 'io.cozy.files'
      }),
      options: expect.objectContaining({ as: 'io.cozy.files/file-foobar51' })
    })
  })

  it('should fetch more files if necessary', async () => {
    const client = new CozyClient({})
    client.query = jest.fn().mockResolvedValue({
      data: generateFile({ i: '51' })
    })
    const fetchMore = jest.fn().mockImplementation(async () => {
      await sleep(50)
    })

    const hasMore = jest.fn().mockReturnValue(true)

    setup({
      client,
      nbFiles: 50,
      totalCount: 100,
      fileId: 'file-foobar48',
      useQueryResultAttributes: {
        fetchMore,
        hasMore
      }
    })

    const viewer = await screen.findByText('Viewer')
    expect(viewer).toBeInTheDocument()
    expect(fetchMore).toHaveBeenCalledTimes(1)
  })

  it('fetches more files near the end of the list when the query holds hidden files', async () => {
    const fetchMore = jest.fn().mockImplementation(() => sleep(50))
    const queryFiles = Array(56)
      .fill(null)
      .map((x, i) => generateFile({ i, type: 'file' }))

    setup({
      nbFiles: 50,
      fileId: 'file-foobar48',
      useQueryResultAttributes: { data: queryFiles, hasMore: true, fetchMore }
    })

    await screen.findByText('Viewer')
    expect(fetchMore).toHaveBeenCalled()
  })
})
