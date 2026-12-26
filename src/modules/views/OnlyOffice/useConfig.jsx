import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useClient, isQueryLoading } from 'cozy-client'
import useFetchJSON from 'cozy-client/dist/hooks/useFetchJSON'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { replaceLocation } from '@/hooks/helpers'
import logger from '@/lib/logger'
import { useOnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'
import { makeOfficeApiUrl } from '@/modules/views/OnlyOffice/apiUrl'
import {
  canOpenPdfWithOnlyOffice,
  isOfficeEnabled
} from '@/modules/views/OnlyOffice/helpers'
import { isPdf } from '@/modules/views/Pdf/helpers'
import {
  makePublicEditorUrl,
  shouldBeOpenedOnOtherInstance
} from '@/modules/views/editor/helpers'
import { useEditorAuthor } from '@/modules/views/editor/useEditorAuthor'

// The interface languages of OnlyOffice for the app locales with a region:
// zh and nl, and zh-TW, the only four-letter code among them
const ONLYOFFICE_LANGS = { zh_CN: 'zh', zh_TW: 'zh-TW', nl_NL: 'nl' }

const ONLYOFFICE_AI_PLUGIN = 'asc.{9DC93CDB-B576-4F0C-B55E-FCC9C48DD007}'

const useConfig = () => {
  const {
    fileId,
    driveId,
    setIsEditorReady,
    isPublic,
    isReadOnly,
    canWritePublicPdf,
    isPublicPdfGrantPending,
    editorMode,
    isEditorModeView,
    setOfficeKey,
    isInIntent
  } = useOnlyOfficeContext()
  const client = useClient()
  const { getSharingById } = useSharingContext()
  const sharing = driveId ? getSharingById(driveId) : null
  const instanceUri = client.getStackClient().uri
  const [currentSearchParams] = useSearchParams()
  const { author, isLoading: isAuthorLoading } = useEditorAuthor({ isPublic })
  const { lang } = useI18n()

  const [config, setConfig] = useState()
  const [status, setStatus] = useState('loading')

  const queryResult = useFetchJSON(
    'GET',
    driveId
      ? `/sharings/drives/${driveId}/office/${fileId}/open`
      : `/office/${fileId}/open`
  )
  const { data, fetchStatus } = queryResult
  const { isDesktop } = useBreakpoints()

  useEffect(() => {
    setStatus(fetchStatus)
  }, [fetchStatus])

  useEffect(() => {
    setConfig()
  }, [isEditorModeView])

  useEffect(() => {
    if (isQueryLoading(queryResult) || fetchStatus === 'error' || config) return

    if (shouldBeOpenedOnOtherInstance(data, instanceUri)) {
      // The page of another instance would take the frame of the intent away
      if (isInIntent) {
        setStatus('viewer')
        return
      }
      // No hash: the public page routes to the editor from these two params.
      const { document_id } = data.data.attributes

      replaceLocation(
        makePublicEditorUrl({
          attributes: data.data.attributes,
          searchParams: [
            ['isOnlyOfficeDocShared', true],
            ['onlyOfficeDocId', document_id]
          ],
          redirectLink: currentSearchParams.get('redirectLink')
        })
      )

      return
    }

    // A redirect answer has no editor config, and we stay here when its
    // address is unreadable.
    const onlyoffice = data?.data?.attributes?.onlyoffice
    if (!onlyoffice?.document) {
      setStatus('viewer')
      return
    }

    const isPdfDoc =
      isPdf(data.data) ||
      onlyoffice.documentType === 'pdf' ||
      onlyoffice.document.fileType === 'pdf'
    if (
      !isOfficeEnabled(isDesktop) ||
      (isPdfDoc && !canOpenPdfWithOnlyOffice(isOfficeEnabled(isDesktop)))
    ) {
      setStatus('viewer')
      return
    }

    // The editor reads the author and mode from its config at mount.
    if (isAuthorLoading || (driveId && !sharing)) return
    if (isPdfDoc && isPublicPdfGrantPending) return

    setOfficeKey(onlyoffice.document.key)

    // Only received drives proxy /open; ownership must come from local sharing state.
    const apiUrl = makeOfficeApiUrl(onlyoffice.url, {
      isServerUrlTrusted: !driveId || sharing?.attributes.owner === true
    })
    if (!apiUrl) {
      logger.error(
        'Refusing the OnlyOffice server URL returned by the open route'
      )
      setStatus('error')
      return
    }

    const serverEditorConfig = onlyoffice.editorConfig ?? onlyoffice.editor
    const canWrite = isPublic && isPdfDoc ? canWritePublicPdf : !isReadOnly
    const docEditorConfig = {
      // complete config doc : https://api.onlyoffice.com/editors/advanced
      document: onlyoffice.document,
      editorConfig: {
        ...serverEditorConfig,
        lang: lang
          ? (ONLYOFFICE_LANGS[lang] ?? lang)
          : serverEditorConfig?.lang,
        mode:
          canWrite && serverEditorConfig?.mode === 'edit' ? editorMode : 'view',
        user: { name: author },
        ...(isPdfDoc && {
          coEditing: { ...serverEditorConfig?.coEditing, mode: 'fast' }
        }),
        customization: {
          ...serverEditorConfig?.customization,
          reviewDisplay: 'markup'
        },
        // The AI plugin of the editor would sit beside the assistant of
        // Twake, which writes in the document through the scribe
        ...(flag('cozy.assistant.enabled') && {
          plugins: { disable: [ONLYOFFICE_AI_PLUGIN] }
        })
      },
      token: onlyoffice.token,
      documentType: onlyoffice.documentType,
      events: {
        onAppReady: () => setIsEditorReady(true)
      }
    }

    // Derived from the validated URL, so the editor never sees the raw value
    // returned by the open route.
    setConfig({
      serverUrl: new URL(apiUrl).origin,
      apiUrl,
      docEditorConfig
    })
  }, [
    driveId,
    sharing,
    editorMode,
    queryResult,
    fetchStatus,
    data,
    config,
    setConfig,
    setIsEditorReady,
    isPublic,
    isReadOnly,
    canWritePublicPdf,
    isPublicPdfGrantPending,
    author,
    isAuthorLoading,
    instanceUri,
    isInIntent,
    isDesktop,
    lang,
    currentSearchParams,
    setOfficeKey
  ])

  return { config, status }
}

export default useConfig
