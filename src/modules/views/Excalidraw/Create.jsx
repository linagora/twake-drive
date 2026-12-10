import React from 'react'
import { Navigate, useLocation, useParams } from 'react-router-dom'

import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import Dialog, { DialogContent } from 'cozy-ui/transpiled/react/Dialog'

import Oops from '@/components/Error/Oops'
import { makeExcalidrawFileRoute } from '@/modules/views/Excalidraw/helpers'
import { useCreateFile } from '@/modules/views/Excalidraw/useCreateFile'

const Create = ({ isPublic = false }) => {
  const { folderId, driveId = undefined } = useParams()
  const { state } = useLocation()
  const { status, fileId } = useCreateFile(folderId, driveId)

  if (status === 'error') {
    return <Oops />
  }

  if (status === 'loaded' && fileId) {
    const url = makeExcalidrawFileRoute(fileId, {
      driveId,
      fromPathname:
        state?.fromPathname ??
        (driveId
          ? `/shareddrive/${driveId}/${folderId}`
          : `/folder/${folderId}`),
      fromPublicFolder: isPublic
    })
    return <Navigate to={url} replace />
  }

  return (
    <Dialog open={true} fullScreen transitionDuration={0}>
      <DialogContent className="u-flex u-flex-column u-flex-items-center u-flex-justify-center">
        <CircularProgress size={80} />
      </DialogContent>
    </Dialog>
  )
}

export default React.memo(Create)
