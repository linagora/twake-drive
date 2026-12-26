import { renderHook, waitFor } from '@testing-library/react'

import { useClient } from 'cozy-client'
import useFetchJSON from 'cozy-client/dist/hooks/useFetchJSON'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { officeDoc } from 'test/data'

import { replaceLocation } from '@/hooks/helpers'
import { useOnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'
import { isOfficeEnabled } from '@/modules/views/OnlyOffice/helpers'
import useConfig from '@/modules/views/OnlyOffice/useConfig'
import { useEditorAuthor } from '@/modules/views/editor/useEditorAuthor'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: jest.fn(),
  isQueryLoading: jest.fn(() => false)
}))
jest.mock('cozy-client/dist/hooks/useFetchJSON', () => ({
  __esModule: true,
  default: jest.fn()
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: jest.fn()
}))
jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams()]
}))
jest.mock('@/modules/views/OnlyOffice/OnlyOfficeProvider', () => ({
  useOnlyOfficeContext: jest.fn()
}))
jest.mock('@/modules/views/editor/useEditorAuthor', () => ({
  useEditorAuthor: jest.fn()
}))
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('@/modules/views/OnlyOffice/helpers'),
  isOfficeEnabled: jest.fn(() => true)
}))
jest.mock('cozy-flags')
jest.mock('twake-i18n', () => ({ useI18n: jest.fn() }))
jest.mock('cozy-sharing', () => ({ useSharingContext: jest.fn() }))
jest.mock('@/lib/logger', () => ({
  __esModule: true,
  default: { error: jest.fn() }
}))
jest.mock('@/hooks/helpers', () => ({
  ...jest.requireActual('@/hooks/helpers'),
  replaceLocation: jest.fn()
}))

// Same instance as the client so the doc is opened locally (no redirect branch).
const officeDocWithoutPublicName = {
  data: {
    ...officeDoc,
    attributes: { ...officeDoc.attributes, public_name: undefined }
  }
}

const pdfOfficeDoc = {
  data: {
    ...officeDoc,
    class: 'pdf',
    name: 'Contract.pdf',
    attributes: {
      ...officeDoc.attributes,
      onlyoffice: {
        ...officeDoc.attributes.onlyoffice,
        documentType: 'pdf',
        document: {
          ...officeDoc.attributes.onlyoffice.document,
          fileType: 'pdf',
          title: 'Contract.pdf',
          permissions: { edit: true }
        }
      }
    }
  }
}

const setup = ({
  data = officeDocWithoutPublicName,
  author = 'Bob',
  isAuthorLoading = false,
  isPublic = false,
  isReadOnly = false,
  canWritePublicPdf = false,
  isPublicPdfGrantPending = false,
  driveId = null,
  sharing = null,
  isInIntent = false,
  serverUrl = data.data.attributes?.onlyoffice?.url,
  lang = 'fr'
} = {}) => {
  useI18n.mockReturnValue({ lang })
  useClient.mockReturnValue({
    getStackClient: () => ({ uri: 'https://bob.cozy.example' })
  })
  useBreakpoints.mockReturnValue({ isDesktop: true })
  useFetchJSON.mockReturnValue({
    data: {
      data: {
        ...data.data,
        attributes: {
          ...data.data.attributes,
          ...(data.data.attributes.onlyoffice && {
            onlyoffice: { ...data.data.attributes.onlyoffice, url: serverUrl }
          })
        }
      }
    },
    fetchStatus: 'loaded'
  })
  useSharingContext.mockReturnValue({
    getSharingById: id => (id === driveId ? sharing : null)
  })
  useEditorAuthor.mockReturnValue({ author, isLoading: isAuthorLoading })
  useOnlyOfficeContext.mockReturnValue({
    fileId: '123',
    driveId,
    setIsEditorReady: jest.fn(),
    isPublic,
    isReadOnly,
    canWritePublicPdf,
    isPublicPdfGrantPending,
    username: undefined,
    isFromSharing: false,
    editorMode: 'edit',
    isEditorModeView: false,
    setOfficeKey: jest.fn(),
    isInIntent
  })

  return renderHook(() => useConfig())
}

describe('useConfig', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    isOfficeEnabled.mockReturnValue(true)
  })

  it('sets the OnlyOffice username from the resolved editor author, even when the office open response has no public_name', async () => {
    const { result } = setup({ author: 'Bob' })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.user.name).toBe(
      'Bob'
    )
  })

  it('opens the editor in the language of the user, not the one of the instance hosting the document', async () => {
    const { result } = setup({
      driveId: 'received-drive',
      sharing: { attributes: { owner: false } },
      lang: 'fr'
    })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.lang).toBe('fr')
  })

  it.each([
    ['zh_CN', 'zh'],
    ['zh_TW', 'zh-TW'],
    ['nl_NL', 'nl']
  ])(
    'gives OnlyOffice the language %s as the code it knows, %s',
    async (lang, code) => {
      const { result } = setup({ lang })

      await waitFor(() => expect(result.current.config).toBeDefined())

      expect(result.current.config.docEditorConfig.editorConfig.lang).toBe(code)
    }
  )

  it('keeps the language returned by the stack when the user has none', async () => {
    const { result } = setup({ lang: null })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.lang).toBe('en')
  })

  it.each([
    { driveId: null, sharing: null },
    { driveId: 'owned-drive', sharing: { attributes: { owner: true } } }
  ])(
    'preserves the locally configured OnlyOffice prefix for $driveId',
    async options => {
      const { result } = setup({
        ...options,
        serverUrl: 'https://proxy.example/onlyoffice/?ignored#ignored'
      })

      await waitFor(() => expect(result.current.config).toBeDefined())

      expect(result.current.config.apiUrl).toBe(
        'https://proxy.example/onlyoffice/web-apps/apps/api/documents/api.js'
      )
      expect(result.current.config.serverUrl).toBe('https://proxy.example')
    }
  )

  it('discards a received drive URL path even when the response claims to be local', async () => {
    const { result } = setup({
      driveId: 'received-drive',
      sharing: { attributes: { owner: false } },
      serverUrl: 'https://bob.cozy.example/sharings/drives/x/downloads/y/p.js?'
    })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.apiUrl).toBe(
      'https://bob.cozy.example/web-apps/apps/api/documents/api.js'
    )
  })

  it('waits for drive ownership before building the config', async () => {
    const { result, rerender } = setup({
      driveId: 'owned-drive',
      serverUrl: 'https://proxy.example/onlyoffice'
    })

    expect(result.current.config).toBeUndefined()

    useSharingContext.mockReturnValue({
      getSharingById: () => ({ attributes: { owner: true } })
    })
    rerender()

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.apiUrl).toBe(
      'https://proxy.example/onlyoffice/web-apps/apps/api/documents/api.js'
    )
  })

  it.each(['javascript:alert(1)//', 'data:text/javascript,alert(1)'])(
    'rejects an invalid locally configured URL: %s',
    async serverUrl => {
      const { result } = setup({ serverUrl })

      await waitFor(() => expect(result.current.status).toBe('error'))

      expect(result.current.config).toBeUndefined()
    }
  )

  it('does not build the config until the editor author is resolved', () => {
    const { result } = setup({ isAuthorLoading: true })

    expect(result.current.config).toBeUndefined()
  })

  it('preserves the editable PDF payload returned by the stack', async () => {
    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    const { result } = setup({ data: pdfOfficeDoc })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig).toEqual(
      expect.objectContaining({
        documentType: 'pdf',
        document: expect.objectContaining({
          fileType: 'pdf',
          permissions: { edit: true }
        }),
        editorConfig: expect.objectContaining({
          mode: 'edit',
          callbackUrl: officeDoc.attributes.onlyoffice.editor.callbackUrl
        })
      })
    )
  })

  // A shared document held elsewhere: the stack sends no editor config
  it('selects the viewer when the other instance has an unreadable address', async () => {
    const { result } = setup({
      data: {
        data: {
          ...officeDoc,
          attributes: {
            ...officeDoc.attributes,
            instance: '[not-an-address',
            onlyoffice: undefined
          }
        }
      }
    })

    await waitFor(() => expect(result.current.status).toBe('viewer'))

    expect(replaceLocation).not.toHaveBeenCalled()
  })

  it('selects the viewer when the answer has no attributes', async () => {
    useFetchJSON.mockReturnValue({ data: { data: {} }, fetchStatus: 'loaded' })
    useI18n.mockReturnValue({ lang: 'fr' })
    useClient.mockReturnValue({
      getStackClient: () => ({ uri: 'https://bob.cozy.example' })
    })
    useBreakpoints.mockReturnValue({ isDesktop: true })
    useSharingContext.mockReturnValue({ getSharingById: () => null })
    useEditorAuthor.mockReturnValue({ author: 'Bob', isLoading: false })
    useOnlyOfficeContext.mockReturnValue({ fileId: '123' })

    const { result } = renderHook(() => useConfig())

    await waitFor(() => expect(result.current.status).toBe('viewer'))
  })

  it('selects the viewer when PDF editing via OnlyOffice is disabled', async () => {
    flag.mockReturnValue(false)
    const { result } = setup({ data: pdfOfficeDoc })

    await waitFor(() => expect(result.current.status).toBe('viewer'))

    expect(result.current.config).toBeUndefined()
  })

  it.each([
    ['an office document', officeDocWithoutPublicName],
    ['a PDF', pdfOfficeDoc]
  ])(
    'gives the editor the whole customization of the stack for %s',
    async (_, doc) => {
      flag.mockImplementation(
        name => name === 'drive.onlyoffice.pdf-editing.enabled'
      )
      const stackCustomization = {
        compactHeader: true,
        customer: {
          address: 'Suresnes',
          logo: 'https://bob.cozy.example/assets/icon-192.png',
          mail: 'support@cozy.example',
          name: 'Twake Workplace',
          www: 'cozy.io'
        },
        feedback: false,
        forcesave: true,
        goback: false
      }
      const { attributes } = doc.data
      const data = {
        data: {
          ...doc.data,
          attributes: {
            ...attributes,
            onlyoffice: {
              ...attributes.onlyoffice,
              editor: {
                ...attributes.onlyoffice.editor,
                customization: stackCustomization
              }
            }
          }
        }
      }
      const { result } = setup({ data })

      await waitFor(() => expect(result.current.config).toBeDefined())

      expect(
        result.current.config.docEditorConfig.editorConfig.customization
      ).toEqual({ ...stackCustomization, reviewDisplay: 'markup' })
    }
  )

  it('leaves out the AI plugin of OnlyOffice when the assistant of Twake is on', async () => {
    flag.mockImplementation(name => name === 'cozy.assistant.enabled')
    const { result } = setup()

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.plugins).toEqual({
      disable: ['asc.{9DC93CDB-B576-4F0C-B55E-FCC9C48DD007}']
    })
  })

  it('keeps the AI plugin of OnlyOffice without the assistant of Twake', async () => {
    flag.mockReturnValue(false)
    const { result } = setup()

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.plugins).toBe(
      undefined
    )
  })

  it('sets read-only Office documents to view mode', async () => {
    const { result } = setup({ isReadOnly: true })

    await waitFor(() => expect(result.current.config).toBeDefined())

    expect(result.current.config.docEditorConfig.editorConfig.mode).toBe('view')
  })

  it.each([
    ['edit', true],
    ['view', false]
  ])(
    'prepares the public PDF session in %s mode only after the grant resolves',
    async (mode, canWrite) => {
      flag.mockImplementation(
        name => name === 'drive.onlyoffice.pdf-editing.enabled'
      )
      const { result, rerender } = setup({
        data: pdfOfficeDoc,
        isPublic: true,
        isPublicPdfGrantPending: true
      })
      expect(result.current.config).toBeUndefined()

      useOnlyOfficeContext.mockReturnValue({
        ...useOnlyOfficeContext(),
        isPublicPdfGrantPending: false,
        canWritePublicPdf: canWrite
      })
      rerender()

      await waitFor(() =>
        expect(result.current.config?.docEditorConfig.editorConfig.mode).toBe(
          mode
        )
      )
    }
  )

  it('honors a view-only server session even when the public PDF grant allows editing', async () => {
    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    const { attributes } = pdfOfficeDoc.data
    const { result } = setup({
      isPublic: true,
      canWritePublicPdf: true,
      data: {
        data: {
          ...pdfOfficeDoc.data,
          attributes: {
            ...attributes,
            onlyoffice: {
              ...attributes.onlyoffice,
              editorConfig: { mode: 'view' }
            }
          }
        }
      }
    })

    await waitFor(() =>
      expect(result.current.config?.docEditorConfig.editorConfig.mode).toBe(
        'view'
      )
    )
  })

  it('selects the viewer without treating disabled Office as an error', async () => {
    isOfficeEnabled.mockReturnValue(false)
    const { result } = setup({ data: pdfOfficeDoc })

    await waitFor(() => expect(result.current.status).toBe('viewer'))

    expect(result.current.config).toBeUndefined()
  })

  // The stack sends no editor config for a classic share held elsewhere
  it.each([
    [null, officeDoc.attributes.onlyoffice],
    ['received-drive', officeDoc.attributes.onlyoffice],
    [null, undefined]
  ])(
    'sends a document resolved elsewhere to its owner before loading sharing %s',
    async (driveId, onlyoffice) => {
      setup({
        driveId,
        data: {
          data: {
            ...officeDoc,
            attributes: {
              ...officeDoc.attributes,
              onlyoffice,
              protocol: 'https',
              instance: 'alice.cozy.example',
              subdomain: 'flat',
              sharecode: 'abc123',
              public_name: 'Bob',
              document_id: 'owner-file-id'
            }
          }
        }
      })

      await waitFor(() =>
        expect(replaceLocation).toHaveBeenCalledWith(
          'https://alice-drive.cozy.example/public/?sharecode=abc123&isOnlyOfficeDocShared=true&onlyOfficeDocId=owner-file-id&username=Bob#/'
        )
      )
    }
  )

  it('shows the viewer instead of leaving the open intent for another instance', async () => {
    const { result } = setup({
      isInIntent: true,
      data: {
        data: {
          ...officeDoc,
          attributes: {
            ...officeDoc.attributes,
            protocol: 'https',
            instance: 'alice.cozy.example',
            subdomain: 'flat',
            sharecode: 'abc123',
            document_id: 'owner-file-id'
          }
        }
      }
    })

    await waitFor(() => expect(result.current.status).toBe('viewer'))
    expect(replaceLocation).not.toHaveBeenCalled()
  })
})
