import React from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'

import { LoaderModal } from '@/components/LoaderModal'
import useDisplayedFolder from '@/hooks/useDisplayedFolder'
import { DuplicateModal } from '@/modules/duplicate/components/DuplicateModal'
import { useQueryMultipleSharedDriveFolders } from '@/modules/shareddrives/hooks/useQueryMultipleSharedDriveFolders'

const DuplicateSharedDriveFilesView = () => {
  const navigate = useNavigate()
  const { state } = useLocation()
  const { driveId } = useParams()
  const { displayedFolder } = useDisplayedFolder()

  const hasFileIds = state?.fileIds !== null && state?.fileIds !== undefined

  const { sharedDriveResults } = useQueryMultipleSharedDriveFolders({
    folderIds: hasFileIds ? state.fileIds : [],
    driveId
  })

  if (!hasFileIds) {
    return <Navigate to=".." replace={true} />
  }

  if (sharedDriveResults && displayedFolder) {
    const onClose = () => {
      navigate('..', { replace: true })
    }

    const entries = sharedDriveResults.map(file => ({
      ...file,
      path: `${displayedFolder.path}/${file.name}`
    }))

    return (
      <DuplicateModal
        currentFolder={displayedFolder}
        entries={entries}
        onClose={onClose}
        showSharedDriveFolder={true}
      />
    )
  }

  return <LoaderModal />
}

export { DuplicateSharedDriveFilesView }
