import React from 'react'
import { Route, useParams, Outlet, Navigate } from 'react-router-dom'

import flag from 'cozy-flags'

import { DriveFolderView } from '../views/Drive/DriveFolderView'
import { getExcalidrawRoutes } from '../views/Excalidraw/routes'
import { getOnlyOfficeRoutes } from '../views/OnlyOffice/routes'
import { getPdfRoutes } from '../views/Pdf/routes'
import RecentView from '../views/Recent'
import RecentNoAccessView from '../views/Recent/RecentNoAccessView'
import SharingsView from '../views/Sharings'
import SharingsFolderView from '../views/Sharings/SharingsFolderView'
import TrashFolderView from '../views/Trash/TrashFolderView'
import ExternalRedirect from './ExternalRedirect'
import Index from './Index'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import Loader from '@/components/Loader'
import {
  ROOT_DIR_ID,
  SHARING_TAB_BY_ME,
  SHARING_TAB_DRIVES,
  SHARING_TAB_WITH_ME,
  TRASH_DIR_ID
} from '@/constants/config'
import { lazyComponent } from '@/lib/lazyComponent'
import { SentryRoutes } from '@/lib/sentry'
import Layout from '@/modules/layout/Layout'
import { PublicNoteRedirect } from '@/modules/navigation/PublicNoteRedirect'
import { SHARED_DRIVE_ROOT_FILE_ROUTE } from '@/modules/routeUtils'
import { FavoritesView } from '@/modules/views/Favorites/FavoritesView'
import { SharedDriveFolderView } from '@/modules/views/SharedDrive/SharedDriveFolderView'
import { LegacySharingsRedirect } from '@/modules/views/Sharings/LegacySharingsRedirect'
import {
  areDrivesAvailable,
  SharingsTabProvider
} from '@/modules/views/Sharings/useSharingsTab'
import {
  SpaceLayout,
  SpaceRootRedirect
} from '@/modules/views/Space/SpaceLayout'

// Only the folder views are in the startup chunks. The viewer, the modals and
// the views opened less often are downloaded when their route matches. The
// viewer is prefetched once the app has loaded, as most visits open a file.
const viewerOptions = { fallback: <FilesViewerLoading /> }
const FilesViewerDrive = lazyComponent(
  () => import(/* webpackPrefetch: true */ '../views/Drive/FilesViewerDrive'),
  viewerOptions
)
const FilesViewerRecent = lazyComponent(
  () => import('../views/Recent/FilesViewerRecent'),
  viewerOptions
)
const FilesViewerSharedDrive = lazyComponent(
  () => import('../views/SharedDrive/FilesViewerSharedDrive'),
  viewerOptions
)
const FilesViewerSharedDriveRootFile = lazyComponent(
  () => import('../views/SharedDrive/FilesViewerSharedDriveRootFile'),
  viewerOptions
)
const SharingsFilesViewer = lazyComponent(
  () => import('../views/Sharings/FilesViewerSharings'),
  viewerOptions
)
const FilesViewerTrash = lazyComponent(
  () => import('../views/Trash/FilesViewerTrash'),
  viewerOptions
)
const FileOpenerExternal = lazyComponent(
  () => import('@/modules/viewer/FileOpenerExternal'),
  viewerOptions
)

const FileHistory = lazyComponent(() => import('@/components/FileHistory'))
const AIAssistantPaywallView = lazyComponent(
  () => import('../views/AI/AIAssistantPaywallView')
)
const OnlyOfficePaywallView = lazyComponent(
  () => import('../views/OnlyOffice/OnlyOfficePaywallView')
)
const FolderDuplicateView = lazyComponent(
  () => import('@/modules/views/Folder/FolderDuplicateView'),
  { name: 'FolderDuplicateView' }
)
const DuplicateSharedDriveFilesView = lazyComponent(
  () => import('@/modules/views/Modal/DuplicateSharedDriveFilesView'),
  { name: 'DuplicateSharedDriveFilesView' }
)
const MoveFilesView = lazyComponent(
  () => import('@/modules/views/Modal/MoveFilesView'),
  { name: 'MoveFilesView' }
)
const MoveSharedDriveFilesView = lazyComponent(
  () => import('@/modules/views/Modal/MoveSharedDriveFilesView'),
  { name: 'MoveSharedDriveFilesView' }
)
const QualifyFileView = lazyComponent(
  () => import('@/modules/views/Modal/QualifyFileView'),
  { name: 'QualifyFileView' }
)
const ShareDisplayedFolderView = lazyComponent(
  () => import('@/modules/views/Modal/ShareDisplayedFolderView'),
  { name: 'ShareDisplayedFolderView' }
)
const ShareFileView = lazyComponent(
  () => import('@/modules/views/Modal/ShareFileView'),
  { name: 'ShareFileView' }
)
const TrashDestroyView = lazyComponent(
  () => import('@/modules/views/Trash/TrashDestroyView'),
  { name: 'TrashDestroyView' }
)
const TrashEmptyView = lazyComponent(
  () => import('@/modules/views/Trash/TrashEmptyView'),
  { name: 'TrashEmptyView' }
)

const pageOptions = name => ({ name, fallback: <Loader /> })
const UploaderComponent = lazyComponent(
  () => import('@/modules/views/Upload/UploaderComponent'),
  pageOptions('UploaderComponent')
)
const FilePickerDemoView = lazyComponent(
  () => import('../views/FilePickerDemo/FilePickerDemoView'),
  pageOptions('FilePickerDemoView')
)
const MoveIntentDemoView = lazyComponent(
  () => import('../views/MoveIntentDemo/MoveIntentDemoView'),
  pageOptions('MoveIntentDemoView')
)
const SearchView = lazyComponent(
  () => import('@/modules/views/Search/SearchView'),
  pageOptions('default')
)
const NextcloudFolderView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudFolderView'),
  pageOptions('NextcloudFolderView')
)
const NextcloudTrashView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudTrashView'),
  pageOptions('NextcloudTrashView')
)
const NextcloudMoveView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudMoveView'),
  { name: 'NextcloudMoveView' }
)
const NextcloudDeleteView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudDeleteView'),
  { name: 'NextcloudDeleteView' }
)
const NextcloudDuplicateView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudDuplicateView'),
  { name: 'NextcloudDuplicateView' }
)
const NextcloudTrashEmptyView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudTrashEmptyView'),
  { name: 'NextcloudTrashEmptyView' }
)
const NextcloudDestroyView = lazyComponent(
  () => import('@/modules/views/Nextcloud/NextcloudDestroyView'),
  { name: 'NextcloudDestroyView' }
)

const FilesRedirect = () => {
  const { folderId } = useParams()
  return <Navigate to={`/folder/${folderId}`} replace={true} />
}

const OutletWrapper = ({ Component }) => (
  <>
    <Component />
    <Outlet />
  </>
)

const SharingsTabLayout = ({ tab }) => (
  <SharingsTabProvider tab={tab}>
    <Outlet />
  </SharingsTabProvider>
)

const sharingsTabRoute = (tab, sharedDrivesEnabled) => (
  <Route key={tab} path={tab} element={<SharingsTabLayout tab={tab} />}>
    <Route index element={<SharingsView />} />
    <Route element={<SharingsView />}>
      <Route
        path="file/:fileId"
        element={<OutletWrapper Component={SharingsFilesViewer} />}
      >
        <Route path="v/revision" element={<FileHistory />} />
        <Route path="v/share" element={<ShareFileView />} />
        <Route path="v/move" element={<MoveFilesView isOpenInViewer />} />
        <Route path="v/duplicate" element={<FolderDuplicateView />} />
      </Route>
      <Route path="file/:fileId/revision" element={<FileHistory />} />
      <Route path="file/:fileId/share" element={<ShareFileView />} />
      <Route
        path="share/shareddrive/:driveId/:fileId"
        element={<ShareFileView />}
      />
      <Route path="file/:fileId/qualify" element={<QualifyFileView />} />
      {sharedDrivesEnabled ? sharedDriveRootFileRoute() : null}
    </Route>
    <Route path="folder/:folderId" element={<SharingsFolderView />}>
      <Route path="file/:fileId" element={<SharingsFilesViewer />} />
      <Route path="file/:fileId/revision" element={<FileHistory />} />
      <Route path="file/:fileId/share" element={<ShareFileView />} />
      <Route path="file/:fileId/qualify" element={<QualifyFileView />} />
      <Route path="share" element={<ShareDisplayedFolderView />} />
    </Route>
    {sharedDrivesEnabled ? sharedDriveFolderRoute() : null}
    <Route path="move" element={<MoveFilesView />} />
  </Route>
)

const sharedDriveRootFileViewerRoutes = () => (
  <>
    <Route path="v/revision" element={<FileHistory />} />
    <Route path="v/share" element={<ShareFileView />} />
    <Route path="revision" element={<FileHistory />} />
    <Route path="share" element={<ShareFileView />} />
  </>
)

const sharedDriveRootFileRoute = () => (
  <Route
    path={SHARED_DRIVE_ROOT_FILE_ROUTE}
    element={<OutletWrapper Component={FilesViewerSharedDriveRootFile} />}
  >
    {sharedDriveRootFileViewerRoutes()}
  </Route>
)

const sharedDriveFolderRoute = (path = 'shareddrive/:driveId/:folderId') => (
  <Route path={path} element={<SharedDriveFolderView />}>
    <Route
      path="file/:fileId"
      element={<OutletWrapper Component={FilesViewerSharedDrive} />}
    >
      <Route
        path="v/move"
        element={<MoveSharedDriveFilesView isOpenInViewer />}
      />
      <Route path="v/duplicate" element={<DuplicateSharedDriveFilesView />} />
      {/* The viewer's Share action navigates to a relative `v/share`; without
          this child route the URL matches nothing and the page goes blank.
          driveId is in the path so the modal resolves a proxied recipient
          document. */}
      <Route path="v/share" element={<ShareFileView />} />
    </Route>
    <Route path="file/:fileId/revision" element={<FileHistory />} />
    <Route path="file/:fileId/v/revision" element={<FileHistory />} />
    <Route path="file/:fileId/share" element={<ShareFileView />} />
    <Route path="share" element={<ShareDisplayedFolderView />} />
    <Route path="move" element={<MoveSharedDriveFilesView />} />
    <Route path="duplicate" element={<DuplicateSharedDriveFilesView />} />
  </Route>
)

const sharedDriveRoutes = () => (
  <>
    {sharedDriveRootFileRoute()}
    {sharedDriveFolderRoute()}
  </>
)

const recentRoute = () => (
  <>
    <Route path="recent" element={<RecentView />}>
      <Route
        path="file/:fileId"
        element={<OutletWrapper Component={FilesViewerRecent} />}
      >
        <Route path="v/revision" element={<FileHistory />} />
        <Route path="v/share" element={<ShareFileView />} />
        <Route path="v/move" element={<MoveFilesView isOpenInViewer />} />
        <Route path="v/duplicate" element={<FolderDuplicateView />} />
      </Route>
      <Route path="file/:fileId/revision" element={<FileHistory />} />
      <Route path="file/:fileId/share" element={<ShareFileView />} />
      <Route path="file/:fileId/qualify" element={<QualifyFileView />} />
      <Route path="share" element={<ShareDisplayedFolderView />} />
      <Route path="move" element={<MoveFilesView />} />
      <Route
        path="shareddrive/:driveId/file/:fileId/share"
        element={<ShareFileView />}
      />
      <Route
        path="shareddrive/:driveId/file/:fileId/revision"
        element={<FileHistory />}
      />
      <Route
        path="shareddrive/:driveId/:folderId/move"
        element={<MoveSharedDriveFilesView />}
      />
    </Route>
    <Route path="recent/no-access/:type" element={<RecentNoAccessView />} />
  </>
)

const getEditorRoutes = () => (
  <>
    {flag('drive.excalidraw.enabled') && getExcalidrawRoutes()}
    {flag('drive.pdf-editor.enabled') && getPdfRoutes()}
  </>
)

const AppRoutes = ({ sharedDrivesEnabled }) => (
  <SentryRoutes>
    <Route path="external/:fileId" element={<ExternalRedirect />} />
    <Route path="external/:driveId/:fileId" element={<ExternalRedirect />} />
    <Route path="note/:fileId" element={<PublicNoteRedirect />} />
    <Route path="note/:driveId/:fileId" element={<PublicNoteRedirect />} />

    {sharedDrivesEnabled ? (
      <Route path="embed/sharings/:driveId" element={<SpaceLayout />}>
        <Route index element={<SpaceRootRedirect />} />
        {sharedDriveFolderRoute(':folderId')}
      </Route>
    ) : null}

    <Route element={<Layout />}>
      <Route path="upload" element={<UploaderComponent />} />
      {flag('drive.file-picker-demo.enabled') && (
        <Route path="file-picker-demo" element={<FilePickerDemoView />} />
      )}
      {flag('drive.move-intent-demo.enabled') && (
        <Route path="move-intent-demo" element={<MoveIntentDemoView />} />
      )}
      <Route path="/files/:folderId" element={<FilesRedirect />} />
      <Route path="/" element={<Index />} />

      <Route
        path="folder"
        element={<Navigate to={ROOT_DIR_ID} replace={true} />}
      />
      <Route path="folder/:folderId" element={<DriveFolderView />}>
        <Route
          path="file/:fileId"
          element={<OutletWrapper Component={FilesViewerDrive} />}
        >
          <Route path="v/revision" element={<FileHistory />} />
          <Route path="v/share" element={<ShareFileView />} />
          <Route path="v/move" element={<MoveFilesView isOpenInViewer />} />
          <Route path="v/duplicate" element={<FolderDuplicateView />} />
          <Route path="v/ai/paywall" element={<AIAssistantPaywallView />} />
        </Route>
        <Route path="file/:fileId/revision" element={<FileHistory />} />
        <Route path="file/:fileId/share" element={<ShareFileView />} />
        <Route path="file/:fileId/qualify" element={<QualifyFileView />} />
        <Route path="paywall" element={<OnlyOfficePaywallView />} />
        <Route path="share" element={<ShareDisplayedFolderView />} />
        <Route path="move" element={<MoveFilesView />} />
        <Route path="duplicate" element={<FolderDuplicateView />} />
      </Route>

      {!flag('drive.hide-nextcloud-dev') ? (
        <>
          <Route
            path="nextcloud/:sourceAccount"
            element={<NextcloudFolderView />}
          >
            <Route path="move" element={<NextcloudMoveView />} />
            <Route path="delete" element={<NextcloudDeleteView />} />
            <Route path="duplicate" element={<NextcloudDuplicateView />} />
          </Route>
          <Route
            path="nextcloud/:sourceAccount/trash"
            element={<NextcloudTrashView />}
          >
            <Route path="empty" element={<NextcloudTrashEmptyView />} />
            <Route path="destroy" element={<NextcloudDestroyView />} />
          </Route>
        </>
      ) : null}

      {sharedDrivesEnabled ? sharedDriveRoutes() : null}

      {recentRoute()}

      <Route
        path="trash"
        element={<Navigate to={TRASH_DIR_ID} replace={true} />}
      />

      <Route path="trash/:folderId" element={<TrashFolderView />}>
        <Route path="file/:fileId" element={<FilesViewerTrash />} />
        <Route path="file/:fileId/revision" element={<FileHistory />} />
        <Route path="empty" element={<TrashEmptyView />} />
        <Route path="destroy" element={<TrashDestroyView />} />
      </Route>

      <Route path="sharings">
        <Route index element={<LegacySharingsRedirect />} />
        {[SHARING_TAB_WITH_ME, SHARING_TAB_BY_ME, SHARING_TAB_DRIVES].map(tab =>
          sharingsTabRoute(tab, sharedDrivesEnabled)
        )}
        <Route path="*" element={<LegacySharingsRedirect />} />
      </Route>

      {getOnlyOfficeRoutes()}

      {getEditorRoutes()}

      <Route path="file/:fileId" element={<FileOpenerExternal />} />

      <Route path="search" element={<SearchView />} />

      <Route path="favorites" element={<FavoritesView />}>
        <Route path="file/:fileId/revision" element={<FileHistory />} />
        <Route path="file/:fileId/share" element={<ShareFileView />} />
        <Route path="file/:fileId/qualify" element={<QualifyFileView />} />
        <Route path="share" element={<ShareDisplayedFolderView />} />
        <Route path="move" element={<MoveFilesView />} />
      </Route>
    </Route>
  </SentryRoutes>
)

const AppRoute = () => <AppRoutes sharedDrivesEnabled={areDrivesAvailable()} />

export default AppRoute
