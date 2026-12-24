import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react'
import { RemoveScroll } from 'react-remove-scroll'
import {
  useLocation,
  useNavigate,
  useOutlet,
  useParams
} from 'react-router-dom'

import { Icon, Share } from '@linagora/twake-icons'
import { useClient } from 'cozy-client'
import flag from 'cozy-flags'
import Button from 'cozy-ui/transpiled/react/Buttons'
import { Dialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import {
  ForwardOrDownloadButton,
  ToolbarButtons,
  SharingButton
} from 'cozy-viewer'
import { useI18n } from 'twake-i18n'

import { ensureFileHasPath } from '@/components/FilesRealTimeQueries'
import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import RightClickFileMenu from '@/components/RightClick/RightClickFileMenu'
import { useCurrentFileId } from '@/hooks'
import { useMoreMenuActions } from '@/hooks/useMoreMenuActions'
import logger from '@/lib/logger'
import { navigateToModal } from '@/modules/actions/helpers'
import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import { DriveFileViewer } from '@/modules/viewer/DriveFileViewer'
import Fallback from '@/modules/viewer/Fallback'
import MoreMenu from '@/modules/viewer/MoreMenu'
import { resolveShouldHideSharingActions } from '@/modules/viewer/shouldHideSharingActions'
import {
  useBrowsableFiles,
  usePointerHandOver
} from '@/modules/viewer/usePointerHandOver'
import {
  isOfficeEnabled,
  makeOnlyOfficeFileRoute
} from '@/modules/views/OnlyOffice/helpers'
import { isPdf } from '@/modules/views/Pdf/helpers'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFileOrFolderByIdQuery
} from '@/queries'

/**
 * Shows a set of files through cozy-ui's Viewer
 *
 * - Re-uses the cozy-client's Query for the current directory files
 *   with the same sort order.
 * - If the file to show is not present in the query results, will call
 *   fetchMore() on the query
 */
const FilesViewer = ({
  filesQuery,
  files,
  onClose,
  onChange,
  viewerProps,
  resolvedFileId
}) => {
  const [currentFile, setCurrentFile] = useState(null)
  const { isDesktop } = useBreakpoints()
  const routeFileId = useCurrentFileId()
  const fileId = resolvedFileId || routeFileId
  const client = useClient()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const { driveId } = useParams()

  const handleOnClose = useCallback(() => {
    if (onClose) {
      onClose()
    }
  }, [onClose])

  const handleOnChange = useCallback(
    nextFile => {
      if (onChange) {
        onChange(nextFile.id)
      }
    },
    [onChange]
  )

  const { browsableFiles, currentIndex } = useBrowsableFiles(files, fileId)
  const hasCurrentIndex = useMemo(() => currentIndex != -1, [currentIndex])
  const viewerFiles = useMemo(
    () => (hasCurrentIndex ? browsableFiles : [currentFile]),
    [hasCurrentIndex, browsableFiles, currentFile]
  )

  useEffect(() => {
    let isMounted = true

    // If we can't find the file in the loaded files, that's probably because the user
    // is trying to open a direct link to a file that wasn't in the first 50 files of
    // the containing folder (it comes from a fetchMore...) ; we load the file attributes
    // directly as a contingency measure
    const fetchFileIfNecessary = async () => {
      if (hasCurrentIndex) return

      try {
        const query = driveId
          ? buildSharedDriveFileOrFolderByIdQuery({ fileId, driveId })
          : buildFileOrFolderByIdQuery(fileId)
        const { data } = await client.fetchQueryAndGetFromState({
          definition: query.definition(),
          options: query.options
        })
        const fileWithPath =
          driveId && isPdf(data) ? data : await ensureFileHasPath(data, client)
        isMounted &&
          setCurrentFile(driveId ? { ...fileWithPath, driveId } : fileWithPath)
      } catch (_e) {
        if (!isMounted) return
        logger.warn("can't find the file")
        handleOnClose()
      }
    }

    fetchFileIfNecessary()

    return () => {
      isMounted = false
    }
  }, [fileId, driveId, hasCurrentIndex, client, handleOnClose])

  const { hasMore, fetchMore, bookmark, data } = filesQuery
  const shouldFetchMore =
    hasMore &&
    (currentIndex === -1 || browsableFiles.length - currentIndex <= 5)
  // A page of pointers advances the query cursor without adding a viewer neighbour.
  const pageCursor = bookmark ?? data?.length
  const fetchingCursor = useRef(null)
  // The file shown when a page failed to load: moving to another one retries
  const [failedFileId, setFailedFileId] = useState(null)
  useEffect(() => {
    if (!shouldFetchMore || failedFileId === fileId) return
    if (fetchingCursor.current === pageCursor) return
    const fetchNextPage = async () => {
      fetchingCursor.current = pageCursor
      setFailedFileId(null)
      try {
        await fetchMore()
      } catch (error) {
        logger.warn('Failed to load more files in the viewer', error)
        setFailedFileId(fileId)
      } finally {
        if (fetchingCursor.current === pageCursor) fetchingCursor.current = null
      }
    }
    fetchNextPage()
  }, [shouldFetchMore, pageCursor, fetchMore, fileId, failedFileId])

  const viewerIndex = useMemo(
    () => (hasCurrentIndex ? currentIndex : 0),
    [hasCurrentIndex, currentIndex]
  )

  const shownFile = viewerFiles[viewerIndex]
  const protectedPointer = isProtectedPointer(shownFile)
  const viewerComponentProps = viewerProps || {}
  const shouldHideSharingActions =
    protectedPointer || resolveShouldHideSharingActions(viewerComponentProps)
  const actions = useMoreMenuActions(currentFile ?? {}, {
    shouldHideIfSharedDriveRecipient: shouldHideSharingActions
  })

  const actionOutlet = useOutlet()
  const { isAmbiguous, isAppPending, isHandingOver } = usePointerHandOver(
    shownFile,
    {
      enabled: shownFile?.id === fileId,
      handOver: actionOutlet === null
    }
  )

  // If we can't find the file, we fallback to the (potentially loading)
  // direct stat made by the viewer
  if (
    (currentIndex === -1 &&
      (!currentFile ||
        currentFile.id !== fileId ||
        (driveId && currentFile.driveId !== driveId))) ||
    isHandingOver
  ) {
    return <FilesViewerLoading />
  }

  if (actionOutlet !== null && (isAmbiguous || isAppPending)) return null

  if ((protectedPointer || isAmbiguous) && actionOutlet === null) {
    return (
      <Dialog
        open
        title={t('FileOpenerExternal.unavailable')}
        onClose={handleOnClose}
      />
    )
  }

  const redirectToPaywall = () => {
    navigate('v/ai/paywall', { replace: true })
  }

  return (
    <RightClickFileMenu
      doc={viewerFiles[viewerIndex]}
      actions={actions}
      disabled={!viewerFiles[viewerIndex]}
      prefixMenuId="FileViewerMenu"
    >
      <RemoveScroll>
        <DriveFileViewer
          footerActions={
            <>
              {!shouldHideSharingActions && <SharingButton />}
              <ForwardOrDownloadButton variant="buttonIcon" />
            </>
          }
          files={viewerFiles}
          currentIndex={viewerIndex}
          onChangeRequest={handleOnChange}
          onCloseRequest={handleOnClose}
          renderFallbackExtraContent={file => <Fallback file={file} t={t} />}
          componentsProps={{
            OnlyOfficeViewer: {
              isEnabled: isOfficeEnabled(isDesktop),
              opener: file =>
                navigate(
                  makeOnlyOfficeFileRoute(file.id, { driveId: file.driveId })
                )
            },
            ...viewerComponentProps,
            ...(protectedPointer && {
              panel: {
                ...viewerComponentProps.panel,
                sharing: {
                  ...viewerComponentProps.panel?.sharing,
                  disabled: true
                }
              }
            }),
            toolbarProps: {
              showFilePath: true,
              onPaywallRedirect: redirectToPaywall,
              ...viewerComponentProps.toolbarProps
            },
            sharingActions: {
              ...viewerComponentProps.sharingActions,
              disabled: shouldHideSharingActions
            }
          }}
        >
          <ToolbarButtons>
            <MoreMenu
              file={viewerFiles[viewerIndex]}
              shouldHideSharingActions={shouldHideSharingActions}
            />

            {flag('drive.new-file-viewer-ui.enabled') &&
              !shouldHideSharingActions && (
                <Button
                  variant="secondary"
                  aria-label={t('Viewer.share_btn')}
                  label={t('Viewer.share_btn')}
                  startIcon={<Icon icon={Share} />}
                  onClick={() =>
                    navigateToModal({
                      navigate,
                      pathname: '',
                      search: location.search,
                      files,
                      path: 'share'
                    })
                  }
                />
              )}
          </ToolbarButtons>
        </DriveFileViewer>
      </RemoveScroll>
    </RightClickFileMenu>
  )
}

export default React.memo(FilesViewer)
