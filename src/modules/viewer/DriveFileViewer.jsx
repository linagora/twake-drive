import React, { useMemo } from 'react'
import { matchPath, Navigate, useLocation, useParams } from 'react-router-dom'

import { useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { DriveFileViewerPresentation } from './DriveFileViewerPresentation'
import { useClassicPdfWriteAccess } from './useClassicPdfWriteAccess'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import { useSharedPdfWriteAccess } from '@/modules/shareddrives/useSharedPdfWriteAccess'
import {
  canEditPdfWithOnlyOffice,
  isDirectPdfOpenEnabled,
  makeOnlyOfficeFileRoute
} from '@/modules/views/OnlyOffice/helpers'
import { isPdf, isPdfEditorEnabled } from '@/modules/views/Pdf/helpers'

// The viewer dispatches on class and uses the file's driveId to download it.
function normalizeViewerFiles({ files, currentIndex, driveId }) {
  const file = files[currentIndex]
  if (!isPdf(file)) return files
  if (file.class === 'pdf') {
    if (!driveId) return files
    if (file.driveId) return files
  }

  const normalized = [...files]
  normalized[currentIndex] = {
    ...file,
    class: 'pdf',
    driveId: file.driveId || driveId
  }
  return normalized
}

function isEditablePdf(file) {
  return (
    file?.class === 'pdf' &&
    !file.trashed &&
    !file.metadata?.paperProps?.isBlank
  )
}

function getPdfEditorAvailability(file, isDesktop, supportsDrivePdfEditor) {
  const editablePdf = isEditablePdf(file)
  const openWithOffice = editablePdf && canEditPdfWithOnlyOffice(isDesktop)
  const hasEditor =
    editablePdf &&
    (openWithOffice || (supportsDrivePdfEditor && isPdfEditorEnabled()))
  return { hasEditor, openWithOffice }
}

function hasPdfWriteAccess({ file, isPublic, canWritePdf, sharing, canWrite }) {
  if (isPublic) return canWritePdf === true
  if (!sharing?.allLoaded) return false
  if (!file.driveId && !file.path) return false
  return Boolean(canWrite)
}

export const DriveFileViewer = ({
  files,
  currentIndex,
  componentsProps,
  isPublic,
  canWritePdf,
  supportsDrivePdfEditor = true,
  disablePdfEditing = false,
  footerActions,
  children,
  disableModal,
  renderFallbackExtraContent,
  onChangeRequest,
  onCloseRequest
}) => {
  const { isDesktop } = useBreakpoints()
  const { driveId } = useParams()
  const { state, pathname, search } = useLocation()
  const sharing = useSharingContext()
  const viewerFiles = useMemo(
    () => normalizeViewerFiles({ files, currentIndex, driveId }),
    [files, currentIndex, driveId]
  )
  const file = viewerFiles[currentIndex]
  const { hasEditor, openWithOffice } = disablePdfEditing
    ? { hasEditor: false, openWithOffice: false }
    : getPdfEditorAvailability(file, isDesktop, supportsDrivePdfEditor)
  const { canWrite, pending } = useSharedPdfWriteAccess({
    fileId: file?.id,
    driveId: file?.driveId,
    enabled: !isPublic && hasEditor
  })
  const classicCanWrite = useClassicPdfWriteAccess({
    file,
    isPublic,
    sharing,
    canWrite:
      hasEditor &&
      hasPdfWriteAccess({
        file,
        isPublic,
        canWritePdf,
        sharing,
        canWrite
      })
  })
  const enabled = Boolean(classicCanWrite)
  const directOpen =
    openWithOffice &&
    !isPublic &&
    state?.directPdfId === file.id &&
    state?.returnToList &&
    !matchPath('/embed/*', pathname) &&
    !matchPath('/trash/*', pathname) &&
    isDirectPdfOpenEnabled()
  if (directOpen && pending) return <FilesViewerLoading />
  if (directOpen && file.driveId && !enabled) {
    // Consume the request so a later permission refresh cannot interrupt reading.
    return <Navigate to={pathname + search} replace />
  }
  if (directOpen && enabled) {
    const officePath = makeOnlyOfficeFileRoute(file.id, {
      driveId: file.driveId,
      fromPathname: state.returnToList,
      fromEdit: true
    })
    return <Navigate to={officePath} replace />
  }

  return (
    <DriveFileViewerPresentation
      files={viewerFiles}
      currentIndex={currentIndex}
      componentsProps={componentsProps}
      isPublic={isPublic}
      footerActions={footerActions}
      disableModal={disableModal}
      renderFallbackExtraContent={renderFallbackExtraContent}
      enabled={enabled}
      openWithOffice={openWithOffice}
      onChangeRequest={onChangeRequest}
      onCloseRequest={onCloseRequest}
    >
      {children}
    </DriveFileViewerPresentation>
  )
}
