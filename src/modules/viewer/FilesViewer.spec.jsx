import { act, render, screen } from '@testing-library/react'
import React from 'react'

import CozyClient, { useQuery } from 'cozy-client'
import flag from 'cozy-flags'

import FilesViewer from './FilesViewer'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { useCurrentFileId } from '@/hooks'
import { replaceLocation } from '@/hooks/helpers'
import {
  isOfficeEnabled,
  canOpenPdfWithOnlyOffice
} from '@/modules/views/OnlyOffice/helpers'

jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('@/modules/views/OnlyOffice/helpers'),
  isOfficeEnabled: jest.fn(() => true),
  canOpenPdfWithOnlyOffice: jest.fn(() => false)
}))

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('lib/logger', () => ({
  error: jest.fn()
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

    beforeEach(() => {
      flag.mockImplementation(name =>
        name === 'boards.client-url' ? 'https://boards.example' : false
      )
    })

    afterEach(() => {
      flag.mockImplementation(() => false)
    })

    const renderPointer = async () => {
      useQuery.mockReturnValue({ data: [pointer], count: 1 })
      useCurrentFileId.mockReturnValue(pointer.id)
      // Lets the viewer settle its fetches before the assertions
      await act(async () => {
        render(
          <AppLike client={new CozyClient({})}>
            <FilesViewer
              files={[pointer]}
              filesQuery={{ data: [pointer], count: 1 }}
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
    client.query = jest.fn().mockResolvedValue({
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
    expect(client.query).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'file-foobar51',
        doctype: 'io.cozy.files'
      })
    )
  })

  it('should call ensureFileHasPath when fetching file', async () => {
    const client = new CozyClient({})
    const fileData = generateFile({ i: '51' })
    const fileWithPath = { ...fileData, path: '/test/path' }

    client.query = jest.fn().mockResolvedValue({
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
    expect(client.query).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'file-foobar51',
        doctype: 'io.cozy.files'
      })
    )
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

  it('disables OnlyOffice as PDF editor when PDF editing flag is off while keeping office enabled for other formats', async () => {
    isOfficeEnabled.mockReturnValue(true)
    canOpenPdfWithOnlyOffice.mockReturnValue(false)

    setup()

    await screen.findByText('Viewer')
    const { componentsProps } = mockViewer.mock.calls[0][0]
    expect(componentsProps.PdfViewer.isPdfEditorEnabled).toBe(false)
    expect(componentsProps.OnlyOfficeViewer.isEnabled).toBe(true)
  })

  it('enables OnlyOffice as PDF editor when PDF editing flag is explicitly on', async () => {
    isOfficeEnabled.mockReturnValue(true)
    canOpenPdfWithOnlyOffice.mockReturnValue(true)

    setup()

    await screen.findByText('Viewer')
    const { componentsProps } = mockViewer.mock.calls[0][0]
    expect(componentsProps.PdfViewer.isPdfEditorEnabled).toBe(true)
    expect(componentsProps.OnlyOfficeViewer.isEnabled).toBe(true)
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
