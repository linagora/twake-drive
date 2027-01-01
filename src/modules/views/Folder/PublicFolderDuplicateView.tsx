import React, { FC } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import { useI18n } from 'twake-i18n'

import PublicFilesUnavailable from '../Public/PublicFilesUnavailable'
import usePublicFileByIdsQuery from '../Public/usePublicFileByIdsQuery'

import { LoaderModal } from '@/components/LoaderModal'
import useDisplayedFolder from '@/hooks/useDisplayedFolder'
import { DuplicateModal } from '@/modules/duplicate/components/DuplicateModal'

const PublicFolderDuplicateView: FC = () => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { state } = useLocation() as {
    state: { fileIds?: string[] }
  }
  const { displayedFolder, isLoading: isFolderLoading } = useDisplayedFolder()

  const hasFileIds = state.fileIds != undefined

  const { files, fetchStatus } = usePublicFileByIdsQuery(
    state.fileIds ?? ([] as string[])
  )

  if (!hasFileIds) {
    return <Navigate to=".." replace={true} />
  }

  if (fetchStatus === 'loaded' && files.length && displayedFolder) {
    const onClose = (): void => {
      navigate('..', { replace: true })
    }

    return (
      <DuplicateModal
        currentFolder={displayedFolder}
        entries={files}
        onClose={onClose}
        isPublic
      />
    )
  }

  const isLoading =
    isFolderLoading || fetchStatus === 'pending' || fetchStatus === 'loading'

  if (isLoading) {
    return <LoaderModal />
  }

  return <PublicFilesUnavailable message={t('DuplicateModal.error')} />
}

export { PublicFolderDuplicateView }
