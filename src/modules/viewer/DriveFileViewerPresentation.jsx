import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import Viewer, { FooterActionButtons } from 'cozy-viewer'

import { PdfEditButton } from './PdfEditButton'

import { makeOnlyOfficeFileRoute } from '@/modules/views/OnlyOffice/helpers'
import { isPdf, makePdfRoute } from '@/modules/views/Pdf/helpers'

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
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const file = files[currentIndex]
  const openEditor = target => {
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
  const viewerKey = isPdf(file)
    ? JSON.stringify([file.driveId, file.id])
    : 'viewer'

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
        PdfViewer: { isPdfEditorEnabled: enabled, opener: openEditor }
      }}
      onChangeRequest={onChangeRequest}
      onCloseRequest={onCloseRequest}
    >
      {children}
      <FooterActionButtons>
        {enabled && <PdfEditButton opener={openEditor} />}
        {footerActions}
      </FooterActionButtons>
    </Viewer>
  )
}
