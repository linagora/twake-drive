import React from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { hasQueryBeenLoaded, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { ShareModal } from 'cozy-sharing'
import { Dialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import { useI18n } from 'twake-i18n'

import { LoaderModal } from '@/components/LoaderModal'
import { isPointerShareCandidate } from '@/modules/externalApps/pointerApps'
import { getSharingsRootRoute } from '@/modules/views/Sharings/routes'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFileOrFolderByIdQuery
} from '@/queries'

const ShareFileView = () => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { fileId, driveId } = useParams()

  const fileQuery = driveId
    ? buildSharedDriveFileOrFolderByIdQuery({ fileId, driveId })
    : buildFileOrFolderByIdQuery(fileId)
  const fileResult = useQuery(fileQuery.definition, fileQuery.options)

  const handleExit = () => {
    navigate({ pathname: '..', search }, { replace: true })
  }

  const handleRevokeSuccess = () => {
    navigate(getSharingsRootRoute(pathname), { replace: true })
  }

  if (hasQueryBeenLoaded(fileResult) && fileResult.data) {
    if (isPointerShareCandidate(fileResult.data)) {
      return (
        <Dialog
          open
          title={t('FileOpenerExternal.unavailable')}
          onClose={handleExit}
        />
      )
    }

    return (
      <ShareModal
        enableActivityReport={flag('drive.public_link_events.enabled') === true}
        document={fileResult.data}
        driveId={driveId}
        documentType="Files"
        sharingDesc={fileResult.data.name}
        onClose={handleExit}
        onRevokeSuccess={handleRevokeSuccess}
        autoOpenShareRestriction={flag('sharing.auto-open-settings.enabled')}
      />
    )
  }

  // After successfully removing self from a shared file, the file is not found anymore but the query is considered loaded
  // We check if the data is null, meaning the sharing has been removed
  if (hasQueryBeenLoaded(fileResult) && !fileResult.data) {
    handleExit()
  }

  // Accessing the URL of a file that doesn't exist anymore (or never existed)
  // e.g. /folder/io.cozy.files.shared-with-me-dir/file/someidresolvingto404/share
  if (fileResult.fetchStatus === 'failed') {
    handleExit()
  }

  return <LoaderModal />
}

export { ShareFileView }
