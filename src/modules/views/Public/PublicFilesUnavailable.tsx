import React, { FC, useEffect } from 'react'
import { Navigate } from 'react-router-dom'

import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'

interface PublicFilesUnavailableProps {
  message: string
}

/**
 * Leaves a dialog of the public folder whose files could not be read: tells the
 * visitor and returns to the folder. The folder is asked to fetch its list
 * again because a public link receives no realtime event, so it may still show
 * a file that is gone.
 */
const PublicFilesUnavailable: FC<PublicFilesUnavailableProps> = ({
  message
}) => {
  const { showAlert } = useAlert()

  useEffect(() => {
    showAlert({ message, severity: 'error', duration: 4000 })
  }, [showAlert, message])

  return <Navigate to=".." replace={true} state={{ refresh: true }} />
}

export default PublicFilesUnavailable
