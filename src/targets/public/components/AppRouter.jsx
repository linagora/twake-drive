import React from 'react'
import { Route, Navigate } from 'react-router-dom'

import { shouldBeOpenedByOnlyOffice } from 'cozy-client/dist/models/file'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import Loader from '@/components/Loader'
import { lazyComponent } from '@/lib/lazyComponent'
import { SentryRoutes } from '@/lib/sentry'
import ExternalRedirect from '@/modules/navigation/ExternalRedirect'
import { PublicNoteRedirect } from '@/modules/navigation/PublicNoteRedirect'
import PublicLayout from '@/modules/public/PublicLayout'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import {
  isExcalidraw,
  isExcalidrawEnabled
} from '@/modules/views/Excalidraw/helpers'
import { getPublicExcalidrawRoutes } from '@/modules/views/Excalidraw/routes'
import {
  isOfficeEnabled,
  canEditPdfWithOnlyOffice,
  makeOnlyOfficeFileRoute
} from '@/modules/views/OnlyOffice/helpers'
import { isPdfEditorEnabled } from '@/modules/views/Pdf/helpers'
import { getPublicPdfRoutes } from '@/modules/views/Pdf/routes'
import { PublicFolderView } from '@/modules/views/Public/PublicFolderView'

// The folder view is in the startup chunks. The viewer, the editors and the
// modals are downloaded when their route matches: a shared folder does not
// need the viewer to show its files.
const LightFileViewer = lazyComponent(
  () => import('@/modules/public/LightFileViewer'),
  { fallback: <FilesViewerLoading /> }
)
const PublicFileViewer = lazyComponent(
  () => import('@/modules/views/Public/PublicFileViewer'),
  { name: 'PublicFileViewer', fallback: <FilesViewerLoading /> }
)
const OnlyOfficeView = lazyComponent(
  () => import('@/modules/views/OnlyOffice'),
  { fallback: <Loader /> }
)
const OnlyOfficeCreateView = lazyComponent(
  () => import('@/modules/views/OnlyOffice/Create'),
  { fallback: <Loader /> }
)
const OnlyOfficePaywallView = lazyComponent(
  () => import('@/modules/views/OnlyOffice/OnlyOfficePaywallView')
)
const FileHistory = lazyComponent(() => import('@/components/FileHistory'))
const MovePublicFilesView = lazyComponent(
  () => import('@/modules/views/Modal/MovePublicFilesView'),
  { name: 'MovePublicFilesView' }
)
const PublicFolderDuplicateView = lazyComponent(
  () => import('@/modules/views/Folder/PublicFolderDuplicateView'),
  { name: 'PublicFolderDuplicateView' }
)

// Group the flag-gated editor routes so the AppRouter switch stays small.
const getPublicEditorRoutes = ({ isReadOnly, isExcalidrawShared, data }) => (
  <>
    {isExcalidrawEnabled() &&
      getPublicExcalidrawRoutes({
        isReadOnly,
        isShared: isExcalidrawShared,
        data
      })}
    {isPdfEditorEnabled() && getPublicPdfRoutes()}
  </>
)

const AppRouter = ({
  isReadOnly,
  username,
  sharedOfficeFileId,
  sharedDocumentId,
  data
}) => {
  const { isDesktop } = useBreakpoints()
  const officeEnabled = isOfficeEnabled(isDesktop)
  const { canWrite: canWritePdf } = usePublicPdfWriteAccess(data)
  const isOnlyOfficeDocShared = Boolean(
    sharedOfficeFileId && sharedOfficeFileId === data?.id
  )
  const resumePdfEdit =
    isOnlyOfficeDocShared && canWritePdf && canEditPdfWithOnlyOffice(isDesktop)
  const isFile = data && data.type === 'file'
  const isExcalidrawShared = isExcalidrawEnabled() && isExcalidraw(data)
  const shouldRedirectToOffice =
    officeEnabled &&
    (shouldBeOpenedByOnlyOffice(data) || resumePdfEdit) &&
    !isExcalidrawShared
  const officeRoute = shouldRedirectToOffice
    ? makeOnlyOfficeFileRoute(data.id, { fromEdit: resumePdfEdit })
    : null

  return (
    <SentryRoutes>
      <Route element={<PublicLayout />}>
        {officeEnabled ? (
          <>
            <Route
              path="onlyoffice/:fileId"
              element={
                <OnlyOfficeView
                  isPublic={true}
                  isReadOnly={isReadOnly}
                  username={username}
                  isFromSharing={isOnlyOfficeDocShared}
                  isInSharedFolder={!isFile}
                />
              }
            >
              <Route
                path="paywall"
                element={<OnlyOfficePaywallView isPublic={true} />}
              />
            </Route>
            <Route
              path="onlyoffice/create/:folderId/:fileClass"
              element={<OnlyOfficeCreateView isPublic={true} />}
            />
            {shouldRedirectToOffice && (
              <Route path="/" element={<Navigate to={officeRoute} replace />} />
            )}
          </>
        ) : (
          <Route path="onlyoffice/*" element={<Navigate to="/" />} />
        )}

        {getPublicEditorRoutes({ isReadOnly, isExcalidrawShared, data })}

        {isFile && (
          <Route
            path="/"
            element={
              <LightFileViewer
                files={[data]}
                isPublic={true}
                canWritePdf={canWritePdf}
              />
            }
          />
        )}

        {!isFile && (
          <>
            <Route
              path="/files/:folderId"
              element={<Navigate to="/folder/:folderId" />}
            />
            <Route
              path="folder"
              element={<PublicFolderView sharedDocumentId={sharedDocumentId} />}
            >
              <Route path="file/:fileId/revision" element={<FileHistory />} />
              <Route
                path="paywall"
                element={<OnlyOfficePaywallView isPublic={true} />}
              />
            </Route>
            <Route
              path="folder/:folderId"
              element={<PublicFolderView sharedDocumentId={sharedDocumentId} />}
            >
              <Route path="file/:fileId" element={<PublicFileViewer />} />
              <Route path="file/:fileId/revision" element={<FileHistory />} />
              <Route
                path="paywall"
                element={<OnlyOfficePaywallView isPublic={true} />}
              />
              <Route path="move" element={<MovePublicFilesView />} />
              <Route path="duplicate" element={<PublicFolderDuplicateView />} />
            </Route>
            <Route path="note/:fileId" element={<PublicNoteRedirect />} />
            <Route path="external/:fileId" element={<ExternalRedirect />} />
            <Route
              path="/*"
              element={<Navigate to={`folder/${sharedDocumentId}`} />}
            />
          </>
        )}
      </Route>
    </SentryRoutes>
  )
}

export default AppRouter
