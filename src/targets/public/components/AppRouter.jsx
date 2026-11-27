import React from 'react'
import { Route, Navigate } from 'react-router-dom'

import { shouldBeOpenedByOnlyOffice } from 'cozy-client/dist/models/file'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import FileHistory from '@/components/FileHistory'
import { SentryRoutes } from '@/lib/sentry'
import ExternalRedirect from '@/modules/navigation/ExternalRedirect'
import { PublicNoteRedirect } from '@/modules/navigation/PublicNoteRedirect'
import LightFileViewer from '@/modules/public/LightFileViewer'
import PublicLayout from '@/modules/public/PublicLayout'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import {
  isExcalidraw,
  isExcalidrawEnabled
} from '@/modules/views/Excalidraw/helpers'
import { getPublicExcalidrawRoutes } from '@/modules/views/Excalidraw/routes'
import { PublicFolderDuplicateView } from '@/modules/views/Folder/PublicFolderDuplicateView'
import { MovePublicFilesView } from '@/modules/views/Modal/MovePublicFilesView'
import OnlyOfficeView from '@/modules/views/OnlyOffice'
import OnlyOfficeCreateView from '@/modules/views/OnlyOffice/Create'
import OnlyOfficePaywallView from '@/modules/views/OnlyOffice/OnlyOfficePaywallView'
import {
  isOfficeEnabled,
  canEditPdfWithOnlyOffice,
  makeOnlyOfficeFileRoute
} from '@/modules/views/OnlyOffice/helpers'
import { isPdfEditorEnabled } from '@/modules/views/Pdf/helpers'
import { getPublicPdfRoutes } from '@/modules/views/Pdf/routes'
import { PublicFileViewer } from '@/modules/views/Public/PublicFileViewer'
import { PublicFolderView } from '@/modules/views/Public/PublicFolderView'

// Group the flag-gated editor routes so the AppRouter switch stays small.
const getPublicEditorRoutes = ({ isReadOnly, isExcalidrawShared, data }) => (
  <>
    {isExcalidrawEnabled() &&
      getPublicExcalidrawRoutes({
        isReadOnly,
        isShared: isExcalidrawShared,
        data
      })}
    {isPdfEditorEnabled() && getPublicPdfRoutes({ isReadOnly })}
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
  const canWritePdf = usePublicPdfWriteAccess(data, isReadOnly)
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
              <Route
                path="file/:fileId"
                element={<PublicFileViewer isReadOnly={isReadOnly} />}
              />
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
