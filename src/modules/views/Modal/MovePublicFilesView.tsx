import React from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { useI18n } from 'twake-i18n'

import PublicFilesUnavailable from '../Public/PublicFilesUnavailable'
import usePublicFileByIdsQuery from '../Public/usePublicFileByIdsQuery'

import { LoaderModal } from '@/components/LoaderModal'
import useDisplayedFolder from '@/hooks/useDisplayedFolder'
import MoveModal from '@/modules/move/MoveModal'

interface LocationState {
  fileIds?: string[]
}

const MovePublicFilesView = (): React.ReactElement => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { state } = useLocation() as { state: LocationState | null }
  const { displayedFolder, isLoading: isFolderLoading } = useDisplayedFolder()

  const fileIds = state?.fileIds

  const { files, fetchStatus } = usePublicFileByIdsQuery(
    fileIds ?? ([] as string[])
  )

  if (fileIds === undefined) {
    return <Navigate to=".." replace={true} />
  }

  if (fetchStatus === 'loaded' && files.length && displayedFolder) {
    const onClose = (): void => {
      navigate('..', { replace: true })
    }

    const onMovingSuccess = (): void => {
      navigate('..', { replace: true, state: { refresh: true } })
    }

    return (
      <MoveModal
        currentFolder={displayedFolder}
        entries={files}
        onClose={onClose}
        onMovingSuccess={onMovingSuccess}
        isPublic
        showNextcloudFolder={false}
      />
    )
  }

  const isLoading =
    isFolderLoading || fetchStatus === 'pending' || fetchStatus === 'loading'

  if (isLoading) {
    return <LoaderModal />
  }

  return (
    <PublicFilesUnavailable
      message={t('Move.error', { smart_count: fileIds.length })}
    />
  )
}

export { MovePublicFilesView }
