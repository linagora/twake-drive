import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import Viewer, { FooterActionButtons, ToolbarButtons } from 'cozy-viewer'

import { PdfEditButton } from './PdfEditButton'
import './pdfViewerLayers.css'

import '@/lib/pdfjsWorker'
import { makeOnlyOfficeFileRoute } from '@/modules/views/OnlyOffice/helpers'
import { isPdf, makePdfRoute } from '@/modules/views/Pdf/helpers'

const usePdfEditorOpener = ({ file, isPublic, enabled, openWithOffice }) => {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()

  return target => {
    if (!enabled || target !== file) return
    const options = {
      driveId: isPublic ? null : file.driveId,
      fromPathname: pathname + search,
      fromPublicFolder: isPublic
    }
    navigate(
      openWithOffice
        ? makeOnlyOfficeFileRoute(file.id, { ...options, fromEdit: true })
        : makePdfRoute(file.id, options),
      { state: { fromPathname: state?.fromPathname } }
    )
  }
}

export const DriveFileViewerPresentation = ({
  files,
  currentIndex,
  componentsProps,
  isPublic,
  footerActions,
  children,
  disableModal,
  renderFallbackExtraContent,
  enabled,
  openWithOffice,
  onChangeRequest,
  onCloseRequest
}) => {
  const { isDesktop } = useBreakpoints()
  const file = files[currentIndex]
  const openEditor = usePdfEditorOpener({
    file,
    isPublic,
    enabled,
    openWithOffice
  })
  const viewerKey = isPdf(file)
    ? JSON.stringify([file.driveId, file.id])
    : 'viewer'
  // The built-in desktop PDF button also checks cozy-viewer's public read-only state.
  const enableBuiltInPdfEdit = enabled && !isPublic
  const hasPublicDesktopEdit = enabled && isPublic && isDesktop
  const hasFooterEdit = enabled && !hasPublicDesktopEdit

  return (
    <Viewer
      key={viewerKey}
      files={files}
      currentIndex={currentIndex}
      isPublic={isPublic}
      disableModal={disableModal}
      renderFallbackExtraContent={renderFallbackExtraContent}
      componentsProps={{
        ...componentsProps,
        PdfViewer: {
          isPdfEditorEnabled: enableBuiltInPdfEdit,
          opener: openEditor
        }
      }}
      onChangeRequest={onChangeRequest}
      onCloseRequest={onCloseRequest}
    >
      {children}
      {hasPublicDesktopEdit && (
        <ToolbarButtons>
          <PdfEditButton opener={openEditor} />
        </ToolbarButtons>
      )}
      <FooterActionButtons>
        {hasFooterEdit && <PdfEditButton opener={openEditor} />}
        {footerActions}
      </FooterActionButtons>
    </Viewer>
  )
}
