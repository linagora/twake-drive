// app.test.js
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import React, { useEffect } from 'react'
import { Outlet } from 'react-router-dom'

import { createMockClient, Q } from 'cozy-client'
import { fetchOwn } from 'cozy-client/dist/models/permission'
import flag from 'cozy-flags'
import getSharedDocument from 'cozy-sharing/dist/getSharedDocument'
import { normalizeDoctypeJsonApi } from 'cozy-stack-client/dist/normalize'

import AppRouter from './AppRouter'
import AppLike from 'test/components/AppLike'

import { isExcalidrawEnabled } from '@/modules/views/Excalidraw/helpers'
import { isOfficeEnabled } from '@/modules/views/OnlyOffice/helpers'

jest.mock('cozy-client/dist/models/permission', () => ({
  ...jest.requireActual('cozy-client/dist/models/permission'),
  fetchOwn: jest.fn()
}))

const client = createMockClient({})

jest.mock('modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('modules/views/OnlyOffice/helpers'),
  isOfficeEnabled: jest.fn().mockImplementation(() => true)
}))

jest.mock('modules/views/Excalidraw/helpers', () => ({
  ...jest.requireActual('modules/views/Excalidraw/helpers'),
  isExcalidrawEnabled: jest.fn().mockImplementation(() => true)
}))

jest.mock('modules/views/Excalidraw', () => {
  return jest.fn().mockImplementation(() => {
    return <div>ExcalidrawView</div>
  })
})

jest.mock('modules/upload/UploadQueue')

jest.mock('@/components/FilesRealTimeQueries', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('modules/views/Public/PublicFolderView', () => ({
  PublicFolderView: jest.fn().mockImplementation(() => {
    return (
      <div>
        PublicFolderView
        <Outlet />
      </div>
    )
  })
}))

jest.mock('modules/public/LightFileViewer', () => {
  return jest.fn().mockImplementation(() => {
    return <div>LightFileViewer</div>
  })
})

jest.mock('@/modules/views/Pdf', () => () => <div data-testid="pdf-editor" />)

jest.mock('@/lib/pdfjsWorker', () => ({}))

jest.mock('react-pdf', () => ({
  Document: ({ onLoadSuccess, children }) => {
    useEffect(() => onLoadSuccess({ numPages: 1 }), [onLoadSuccess])
    return <div>{children}</div>
  },
  Page: () => <p>PDF fixture page</p>
}))

jest.mock('modules/views/OnlyOffice', () => {
  return jest.fn().mockImplementation(() => {
    return <div>OnlyOfficeView</div>
  })
})

describe('Public AppRouter', () => {
  beforeEach(() => {
    isOfficeEnabled.mockImplementation(() => true)
    fetchOwn.mockResolvedValue([])
  })

  // AppLike mounts a HashRouter: a pathname would leave every render on '/'.
  const setupRouter = ({
    route = '/',
    data = {},
    routerClient = client,
    ...props
  } = {}) => {
    window.location.hash = `#${route}`
    render(
      <AppLike client={routerClient}>
        <AppRouter history={history} data={data} {...props} />
      </AppLike>
    )
  }

  it('should display the folder view when accessing something other than a file', async () => {
    setupRouter()

    expect(screen.getByText('PublicFolderView')).toBeInTheDocument()
  })

  it('should render viewer when accessing a file', async () => {
    setupRouter({ data: { type: 'file' } })

    expect(await screen.findByText('LightFileViewer')).toBeInTheDocument()
  })

  const textDocument = {
    id: 'doc-id',
    _type: 'io.cozy.files',
    name: 'document.docx',
    type: 'file',
    class: 'text',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }

  it('should render onlyoffice view when accessing a document file with /', async () => {
    setupRouter({ data: textDocument })

    expect(await screen.findByText('OnlyOfficeView')).toBeInTheDocument()
  })

  it('should render onlyoffice view when  accessing a document file with /onlyofficeid', async () => {
    setupRouter({ data: textDocument, route: '/onlyoffice/id' })

    expect(screen.getByText('OnlyOfficeView')).toBeInTheDocument()
  })

  it.each([
    ['ordinary writable link', null, false, ['ALL'], false],
    ['explicit relay', 'pdf-id', false, ['PUT'], true],
    ['relay for another file', 'other', false, ['ALL'], false],
    ['read-only document', 'pdf-id', false, ['GET'], false],
    [
      'permission inherited from a folder',
      'pdf-id',
      false,
      ['PUT'],
      true,
      'parent-id'
    ],
    [
      'permission for another document',
      'pdf-id',
      false,
      ['PUT'],
      false,
      'other-id'
    ]
  ])(
    'opens OnlyOffice only for a writable PDF relay: %s',
    async (
      _,
      sharedOfficeFileId,
      isReadOnly,
      verbs,
      resumes,
      permittedId = 'pdf-id'
    ) => {
      flag.mockImplementation(name =>
        [
          'drive.onlyoffice.pdf-editing.enabled',
          'drive.office.enabled',
          'drive.office.touchScreen.enabled',
          'drive.office.write'
        ].includes(name)
      )
      fetchOwn.mockResolvedValue([
        { type: 'io.cozy.files', values: [permittedId], verbs }
      ])
      await act(async () => {
        setupRouter({
          data: {
            id: 'pdf-id',
            type: 'file',
            class: 'pdf',
            dir_id: permittedId === 'parent-id' ? 'parent-id' : null
          },
          sharedOfficeFileId,
          isReadOnly
        })
      })
      if (resumes) {
        expect(await screen.findByText('OnlyOfficeView')).toBeInTheDocument()
        expect(window.location.hash).toBe('#/onlyoffice/pdf-id?fromEdit=true')
      } else {
        expect(await screen.findByText('LightFileViewer')).toBeInTheDocument()
        expect(window.location.hash).toBe('#/')
      }
    }
  )

  it('does not let a read-only rule mask a writable folder rule on an editable page', async () => {
    flag.mockImplementation(() => true)
    fetchOwn.mockResolvedValue([
      { type: 'io.cozy.files', values: ['pdf-id'], verbs: ['GET'] },
      { type: 'io.cozy.files', values: ['root'], verbs: ['PUT'] }
    ])
    client.fetchQueryAndGetFromState = async ({ definition }) => ({
      data: definition.id === 'parent' ? { id: 'parent', dir_id: 'root' } : null
    })
    setupRouter({
      data: { id: 'pdf-id', type: 'file', class: 'pdf', dir_id: 'parent' },
      sharedOfficeFileId: 'pdf-id',
      isReadOnly: false
    })
    expect(await screen.findByText('OnlyOfficeView')).toBeInTheDocument()
  })

  async function makeMixedPublicLink({
    grant,
    pdfResource,
    folderResource
  } = {}) {
    const normalize = normalizeDoctypeJsonApi('io.cozy.files')
    const folder = normalize({
      id: 'public-folder',
      type: 'io.cozy.files',
      ...folderResource,
      attributes: { type: 'directory', ...folderResource?.attributes }
    })
    const makePdf = (id, resource) =>
      normalize({
        id,
        type: 'io.cozy.files',
        ...resource,
        attributes: {
          name: `${id}.pdf`,
          type: 'file',
          class: 'pdf',
          mime: 'application/pdf',
          created_at: '2026-01-01T12:00:00Z',
          updated_at: '2026-01-01T12:00:00Z',
          dir_id: folder.id,
          ...resource?.attributes
        }
      })
    const writable = makePdf('writable-pdf', pdfResource)
    const sibling = makePdf('read-only-pdf')
    const permissions = {
      folder: { type: 'io.cozy.files', values: [folder.id], verbs: ['GET'] },
      pdf: {
        type: 'io.cozy.files',
        values: [writable.id],
        verbs: ['PUT'],
        ...grant
      },
      preview: { type: 'io.cozy.files', values: [writable.id], verbs: ['GET'] }
    }
    const routerClient = createMockClient({
      queries: Object.fromEntries(
        [folder, writable, sibling].map(file => [
          `io.cozy.files/${file.id}`,
          {
            doctype: 'io.cozy.files',
            definition: Q('io.cozy.files').getById(file.id),
            data: [file]
          }
        ])
      )
    })
    const permissionDocument = { data: { attributes: { permissions } } }
    const collection = routerClient.collection.bind(routerClient)
    jest.spyOn(routerClient, 'collection').mockImplementation(doctype => {
      if (doctype === 'io.cozy.permissions') {
        return {
          getOwnPermissions: async () => permissionDocument,
          fetchOwnPermissions: async () => permissionDocument
        }
      }
      return Object.assign(collection(doctype), {
        statById: async () => ({ included: [writable, sibling] }),
        getDownloadLinkById: async () => '/fixture.pdf'
      })
    })
    fetchOwn.mockImplementation(
      jest.requireActual('cozy-client/dist/models/permission').fetchOwn
    )
    const shared = await getSharedDocument(routerClient)
    expect(shared).toEqual({ id: folder.id, isReadOnly: true })
    return {
      routerClient,
      folder,
      writable,
      sibling,
      isReadOnly: shared.isReadOnly
    }
  }

  it.each([
    ['by ID', {}],
    [
      'by tag',
      {
        grant: { selector: 'tags', values: ['review'] },
        pdfResource: { attributes: { tags: ['other', 'review'] } }
      }
    ]
  ])(
    'opens the native editor for a writable PDF selected %s',
    async (_, link) => {
      flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
      const { routerClient, folder, writable, isReadOnly } =
        await makeMixedPublicLink(link)
      setupRouter({
        route: `/folder/${folder.id}/file/${writable.id}`,
        data: folder,
        routerClient,
        isReadOnly,
        sharedDocumentId: folder.id
      })
      expect(await screen.findByText('PDF fixture page')).toBeInTheDocument()
      fireEvent.click(await screen.findByTestId('pdf-edit-button'))
      expect(await screen.findByTestId('pdf-editor')).toBeInTheDocument()
      expect(window.location.hash.split('?')[0]).toBe(`#/pdf/${writable.id}`)
    }
  )

  const reference = { type: 'io.cozy.albums', id: 'album/one' }
  const referencedResource = {
    relationships: { referenced_by: { data: [reference] } }
  }
  const qualifiedReference = 'io.cozy.albums/album/one'

  it.each([
    [
      'a tag on its parent',
      'tags',
      'review',
      null,
      { attributes: { tags: ['review'] } }
    ],
    [
      'a bare reference on the PDF',
      'referenced_by',
      'album/one',
      referencedResource,
      null
    ],
    [
      'a qualified reference on the PDF',
      'referenced_by',
      qualifiedReference,
      referencedResource,
      null
    ],
    [
      'a bare reference on its parent',
      'referenced_by',
      'album/one',
      null,
      referencedResource
    ]
  ])(
    'allows direct edit by %s',
    async (_, selector, value, pdfResource, folderResource) => {
      flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
      const { routerClient, folder, writable, isReadOnly } =
        await makeMixedPublicLink({
          grant: { selector, values: [value] },
          pdfResource,
          folderResource
        })
      setupRouter({
        route: `/pdf/${writable.id}`,
        data: folder,
        routerClient,
        isReadOnly,
        sharedDocumentId: folder.id
      })
      expect(await screen.findByTestId('pdf-editor')).toBeInTheDocument()
    }
  )

  it('does not apply a qualified reference grant to a parent directory', async () => {
    flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
    const { routerClient, folder, writable, isReadOnly } =
      await makeMixedPublicLink({
        grant: { selector: 'referenced_by', values: [qualifiedReference] },
        folderResource: referencedResource
      })
    setupRouter({
      route: `/pdf/${writable.id}`,
      data: folder,
      routerClient,
      isReadOnly,
      sharedDocumentId: folder.id
    })
    expect(await screen.findByText('PublicFolderView')).toBeInTheDocument()
    expect(screen.queryByTestId('pdf-editor')).toBe(null)
    expect(window.location.hash).toBe(`#/folder/${folder.id}`)
  })

  it('keeps the editor unavailable for a read-only sibling in the same public folder', async () => {
    flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
    const { routerClient, folder, sibling, isReadOnly } =
      await makeMixedPublicLink()
    setupRouter({
      route: `/pdf/${sibling.id}`,
      data: folder,
      routerClient,
      isReadOnly,
      sharedDocumentId: folder.id
    })
    expect(await screen.findByText('PublicFolderView')).toBeInTheDocument()
    expect(screen.queryByTestId('pdf-editor')).toBe(null)
    expect(window.location.hash).toBe(`#/folder/${folder.id}`)
  })

  it('resumes OnlyOffice editing for a writable PDF in the same read-only public folder', async () => {
    flag.mockImplementation(() => true)
    const { routerClient, writable, isReadOnly } = await makeMixedPublicLink()
    setupRouter({
      data: writable,
      routerClient,
      isReadOnly,
      sharedOfficeFileId: writable.id
    })
    expect(await screen.findByText('OnlyOfficeView')).toBeInTheDocument()
    expect(window.location.hash).toBe(
      `#/onlyoffice/${writable.id}?fromEdit=true`
    )
  })

  it('should keep the public PDF viewer when Office is disabled', async () => {
    isOfficeEnabled.mockImplementation(() => false)
    await act(async () => {
      setupRouter({
        data: {
          id: 'pdf-id',
          name: 'contract.pdf',
          type: 'file',
          class: 'pdf',
          mime: 'application/pdf'
        }
      })
    })

    expect(screen.queryByText('OnlyOfficeView')).toBe(null)
    expect(screen.queryByText('LightFileViewer')).toBeInTheDocument()
  })

  it('should redirect onlyoffice route to file viewer if office is disabled', async () => {
    isOfficeEnabled.mockImplementation(() => false)

    setupRouter({ data: textDocument, route: '/onlyoffice/id' })

    expect(screen.getByText('LightFileViewer')).toBeInTheDocument()
  })

  it('should render the excalidraw view when a shared folder page targets a drawing', async () => {
    setupRouter({ route: '/excalidraw/file-id' })

    expect(await screen.findByText('ExcalidrawView')).toBeInTheDocument()
  })

  it('should redirect the excalidraw route to the folder view when excalidraw is disabled', async () => {
    isExcalidrawEnabled.mockImplementation(() => false)

    setupRouter({ route: '/excalidraw/file-id' })

    expect(screen.getByText('PublicFolderView')).toBeInTheDocument()
  })
})
