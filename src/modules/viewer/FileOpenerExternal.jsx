/**
 * This component was previously named FileOpener
 * It has been renamed since it is used in :
 *  - an intent handler (aka service)
 *  - via cozydrive://
 */

import React, { useEffect, useState } from 'react'
import { RemoveScroll } from 'react-remove-scroll'
import { Navigate, useNavigate, useParams } from 'react-router-dom'

import { useClient } from 'cozy-client'
import { shouldBeOpenedByOnlyOffice } from 'cozy-client/dist/models/file'
import Box from 'cozy-ui/transpiled/react/Box'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import {
  ForwardOrDownloadButton,
  ToolbarButtons,
  SharingButton
} from 'cozy-viewer'
import { translate, useI18n } from 'twake-i18n'

import OpenInNewTabButton from '@/components/EditorToolbar/OpenInNewTabButton'
import { ensureFileHasPath } from '@/components/FilesRealTimeQueries'
import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import { isProtectedDocsPointer } from '@/modules/externalApps/pointerApps'
import IntentError from '@/modules/services/components/IntentError'
import { DriveFileViewer } from '@/modules/viewer/DriveFileViewer'
import Fallback from '@/modules/viewer/Fallback'
import { usePointerHandOver } from '@/modules/viewer/usePointerHandOver'
import {
  isOfficeEnabled,
  makeOnlyOfficeFileRoute
} from '@/modules/views/OnlyOffice/helpers'
import { buildFileOrFolderByIdQuery } from '@/queries'

const IntentFileError = ({ status }) => {
  const { t } = useI18n()

  return [403, 404].includes(status) ? (
    <IntentError
      title={t('FileOpenerExternal.unavailable')}
      text={t('FileOpenerExternal.unavailableReason')}
    />
  ) : (
    <IntentError title={t('error.open_file')} />
  )
}

const FileNotFoundError = translate()(({ t }) => (
  <pre className="u-error">{t('FileOpenerExternal.fileNotFoundError')}</pre>
))

const FileOpener = props => {
  const navigate = useNavigate()
  const { isDesktop } = useBreakpoints()
  const officeEnabled = isOfficeEnabled(isDesktop)
  const { t } = useI18n()
  const { fileId } = useParams()
  const { showAlert } = useAlert()

  const client = useClient()
  const [state, setState] = useState({
    loading: true,
    file: null
  })

  const { service, onReadyToUse } = props
  const isInIntent = service !== undefined
  const { file, loading, fileNotFound, error } = state

  const requestedFileId = fileId ?? props.fileId
  useEffect(() => {
    if (!requestedFileId) return
    let active = true
    const loadFileInfo = async () => {
      try {
        setState({ fileNotFound: false, loading: true })
        const query = buildFileOrFolderByIdQuery(requestedFileId)
        const { data } = await client.fetchQueryAndGetFromState({
          definition: query.definition(),
          options: query.options
        })
        if (!active) return
        const file = await ensureFileHasPath(data, client)

        if (active) setState({ file, loading: false })
      } catch (error) {
        if (!active) return
        setState({ fileNotFound: true, loading: false, error })
        if (isInIntent) return
        showAlert({
          message: t('alert.could_not_open_file')
        })
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadFileInfo()
    return () => {
      active = false
    }
  }, [client, isInIntent, requestedFileId, showAlert, t])

  // The caller of an intent shows its loading state until the file shows
  useEffect(() => {
    if (!loading) onReadyToUse?.()
  }, [loading, onReadyToUse])

  const isHandingOver = usePointerHandOver(file, {
    enabled: !service && !loading && file?.id === requestedFileId
  })
  if (isHandingOver) return <FilesViewerLoading />

  const protectedDocs = isProtectedDocsPointer(file)
  if (
    !isInIntent &&
    !loading &&
    file?.id === requestedFileId &&
    protectedDocs
  ) {
    return <IntentError title={t('FileOpenerExternal.unavailable')} />
  }

  // An Office document does not need the intermediate viewer with its
  // "Open with Only Office" button: go straight to the editor, like the
  // folder views and the public preview already do.
  if (
    !loading &&
    !fileNotFound &&
    file &&
    file.id === requestedFileId &&
    officeEnabled &&
    shouldBeOpenedByOnlyOffice(file)
  ) {
    return (
      <Navigate
        to={makeOnlyOfficeFileRoute(file.id, { driveId: file.driveId })}
        replace
      />
    )
  }

  return (
    <Box
      className="u-pos-absolute u-w-100 u-h-100"
      bgcolor={isDesktop ? 'grey.A400' : 'background.paper'}
    >
      {loading && (
        <div className="u-pos-absolute u-top-0 u-bottom-0 u-left-0 u-right-0 u-flex u-flex-items-center u-flex-justify-center">
          <CircularProgress
            className={isDesktop ? 'u-primaryContrastTextColor' : null}
            color={isDesktop ? 'inherit' : 'primary'}
            size={80}
          />
        </div>
      )}
      {fileNotFound && isInIntent && <IntentFileError status={error.status} />}
      {fileNotFound && !isInIntent && <FileNotFoundError />}
      {!loading && !fileNotFound && file?.id === requestedFileId && (
        <RemoveScroll>
          <DriveFileViewer
            footerActions={
              <>
                {!protectedDocs && <SharingButton />}
                <ForwardOrDownloadButton variant="buttonIcon" />
              </>
            }
            files={[file]}
            currentIndex={0}
            supportsDrivePdfEditor={!isInIntent}
            onChangeRequest={() => {}}
            onCloseRequest={service ? () => service.terminate() : null}
            renderFallbackExtraContent={file => <Fallback file={file} t={t} />}
            componentsProps={{
              panel: protectedDocs ? { sharing: { disabled: true } } : null,
              OnlyOfficeViewer: {
                isEnabled: officeEnabled,
                opener: file =>
                  navigate(
                    makeOnlyOfficeFileRoute(file.id, { driveId: file.driveId })
                  )
              }
            }}
          >
            <ToolbarButtons>
              {isInIntent && (
                <OpenInNewTabButton
                  fileId={file.id}
                  className="u-primaryContrastTextColor"
                />
              )}
              {!protectedDocs && <SharingButton variant="iconButton" />}
            </ToolbarButtons>
          </DriveFileViewer>
        </RemoveScroll>
      )}
    </Box>
  )
}

export default FileOpener
