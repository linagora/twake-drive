import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Outlet, useNavigate, useParams } from 'react-router-dom'

import { connectToTwakeSpace, embedRoute } from '@linagora/twake-embed'
import { hasQueryBeenLoaded, useQuery } from 'cozy-client'
import { Layout as LayoutUI } from 'cozy-ui/transpiled/react/Layout'
import { ThemeProvider } from 'cozy-ui/transpiled/react/styles'

import { connectSpaceOverlay } from './connectSpaceOverlay'

import FilesRealTimeQueries from '@/components/FilesRealTimeQueries'
import FileListRowsPlaceholder from '@/modules/filelist/FileListRowsPlaceholder'
import { SPACE_EMBED_PREFIX } from '@/modules/routeUtils'
import { SelectionProvider } from '@/modules/selection/SelectionProvider'
import { getFolderIdFromSharing } from '@/modules/shareddrives/helpers'
import { NewItemHighlightProvider } from '@/modules/upload/NewItemHighlightProvider'
import UploadQueue from '@/modules/upload/UploadQueue'
import FolderView from '@/modules/views/Folder/FolderView'
import { buildSharedDriveIdQuery } from '@/queries'

let space = null
const filesByDrive = new Map()

const filesMetadata = () =>
  Array.from(filesByDrive, ([resourceId, value]) => ({
    resourceId,
    name: 'files.count',
    value
  }))

const reportSpaceFiles = (driveId, count) => {
  if (space === null || filesByDrive.get(driveId) === count) return
  filesByDrive.set(driveId, count)
  space.reportMetadata(filesMetadata())
}

let scrollElement = null
let stopWatchingScroll = null

const watchSpaceScroll = element => {
  stopWatchingScroll?.()
  scrollElement = element
  stopWatchingScroll = space?.watchScroll(element) ?? null
  return () => {
    if (scrollElement !== element) return
    stopWatchingScroll?.()
    scrollElement = null
    stopWatchingScroll = null
  }
}

const reportOverlayRegion = region => space?.reportOverlayRegion(region)

const makeOverlayTheme = overlay => outerTheme => {
  const container = () => overlay.getBody()
  return {
    ...outerTheme,
    props: {
      ...outerTheme.props,
      MuiDialog: { ...outerTheme.props?.MuiDialog, container },
      MuiDrawer: { ...outerTheme.props?.MuiDrawer, container }
    }
  }
}

const useTwakeSpace = () => {
  const [overlay] = useState(() => connectSpaceOverlay(reportOverlayRegion))
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  useEffect(() => {
    space = connectToTwakeSpace({
      embedPrefix: SPACE_EMBED_PREFIX,
      hashRouting: true
    })
    if (!space) return

    const show = (driveId, path) =>
      navigateRef.current(embedRoute(SPACE_EMBED_PREFIX, driveId) + path, {
        replace: true
      })
    space.syncHistory({ onLoad: show, onNavigate: show })
    if (filesByDrive.size > 0) space.reportMetadata(filesMetadata())
    if (scrollElement) stopWatchingScroll = space.watchScroll(scrollElement)
    const { disconnect } = space
    return () => {
      disconnect()
      space = null
      stopWatchingScroll = null
    }
  }, [])

  return overlay
}

const SpaceLayout = () => {
  const overlay = useTwakeSpace()
  const overlayTheme = useMemo(
    () => (overlay ? makeOverlayTheme(overlay) : null),
    [overlay]
  )

  const layout = (
    <LayoutUI monoColumn withTopBar={false}>
      <NewItemHighlightProvider>
        <UploadQueue />
        <FilesRealTimeQueries />
        <SelectionProvider>
          <Outlet />
        </SelectionProvider>
      </NewItemHighlightProvider>
    </LayoutUI>
  )

  if (!overlayTheme) return layout
  return <ThemeProvider theme={overlayTheme}>{layout}</ThemeProvider>
}

const SpaceRootRedirect = () => {
  const { driveId } = useParams()
  const sharingQuery = buildSharedDriveIdQuery({ driveId })
  const sharingResult = useQuery(sharingQuery.definition, sharingQuery.options)

  if (
    !hasQueryBeenLoaded(sharingResult) &&
    sharingResult.fetchStatus !== 'failed'
  ) {
    return (
      <FolderView>
        <FileListRowsPlaceholder />
      </FolderView>
    )
  }

  const folderId =
    sharingResult.data && getFolderIdFromSharing(sharingResult.data)
  if (!folderId) {
    return <FolderView isNotFound />
  }

  return <Navigate to={folderId} replace />
}

export {
  SpaceLayout,
  SpaceRootRedirect,
  reportSpaceFiles,
  useTwakeSpace,
  watchSpaceScroll
}
