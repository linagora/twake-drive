import React, { useCallback, useEffect, useState, useMemo } from 'react'
import { RemoveScroll } from 'react-remove-scroll'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { Icon, Share } from '@linagora/twake-icons'
import { useClient } from 'cozy-client'
import flag from 'cozy-flags'
import Button from 'cozy-ui/transpiled/react/Buttons'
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
import { replaceLocation } from '@/hooks/helpers'
import { useMoreMenuActions } from '@/hooks/useMoreMenuActions'
import logger from '@/lib/logger'
import { navigateToModal } from '@/modules/actions/helpers'
import { pointerOpenURLOf } from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { DriveFileViewer } from '@/modules/viewer/DriveFileViewer'
import Fallback from '@/modules/viewer/Fallback'
import MoreMenu from '@/modules/viewer/MoreMenu'
import { resolveShouldHideSharingActions } from '@/modules/viewer/shouldHideSharingActions'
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
  const [fetchingMore, setFetchingMore] = useState(false)
  const { isDesktop } = useBreakpoints()
  const routeFileId = useCurrentFileId()
  const fileId = resolvedFileId || routeFileId
  const client = useClient()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const { driveId } = useParams()
  const { apps, loaded: appsLoaded, failed: appsFailed } = usePointerApps()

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

  // The arrows skip the pointers: each one would leave Drive for its app
  const browsableFiles = useMemo(
    () => files.filter(f => f.id === fileId || !pointerOpenURLOf(apps, f)),
    [files, fileId, apps]
  )
  const currentIndex = useMemo(() => {
    return browsableFiles.findIndex(f => f.id === fileId)
  }, [browsableFiles, fileId])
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

  useEffect(() => {
    let isMounted = true

    // If we get close of the last file fetched, but we know there are more in the folder
    // (it shouldn't happen in /recent), we fetch more files
    const fetchMoreIfNecessary = async () => {
      if (fetchingMore) {
        return
      }

      setFetchingMore(true)
      try {
        const currentIndex = files.findIndex(f => f.id === fileId)

        if (
          (files.length - currentIndex <= 5 || currentIndex === -1) &&
          filesQuery.hasMore &&
          isMounted
        ) {
          await filesQuery.fetchMore()
        }
      } finally {
        setFetchingMore(false)
      }
    }

    fetchMoreIfNecessary()

    return () => {
      isMounted = false
    }
  }, [fetchingMore, filesQuery, files, fileId])

  const viewerIndex = useMemo(
    () => (hasCurrentIndex ? currentIndex : 0),
    [hasCurrentIndex, currentIndex]
  )

  const viewerComponentProps = viewerProps || {}
  const shouldHideSharingActions =
    resolveShouldHideSharingActions(viewerComponentProps)
  const actions = useMoreMenuActions(currentFile ?? {}, {
    shouldHideIfSharedDriveRecipient: shouldHideSharingActions
  })

  // A pointer opens in its app, as from a list, whatever led here: a search
  // result or a link. Until the apps are known, a pointer looks like a plain file.
  const shownFile = viewerFiles[viewerIndex]
  const pointerURL = pointerOpenURLOf(apps, shownFile)
  const isPointerPending =
    Boolean(shownFile?.metadata?.externalId) && !appsLoaded && !appsFailed
  useEffect(() => {
    if (pointerURL) replaceLocation(pointerURL)
  }, [pointerURL])

  // If we can't find the file, we fallback to the (potentially loading)
  // direct stat made by the viewer
  if (
    (currentIndex === -1 &&
      (!currentFile ||
        currentFile.id !== fileId ||
        (driveId && currentFile.driveId !== driveId))) ||
    pointerURL ||
    isPointerPending
  ) {
    return <FilesViewerLoading />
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
