import React from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { hasQueryBeenLoaded, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import { ShareModal } from 'cozy-sharing'

import { LoaderModal } from '@/components/LoaderModal'
import {
  getProtectedPointerId,
  isProtectedPointer,
  pointerAppOf
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { PointerShareDialog } from '@/modules/views/Modal/PointerShareDialog'
import { getSharingsRootRoute } from '@/modules/views/Sharings/routes'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFileOrFolderByIdQuery
} from '@/queries'

const ShareFileView = () => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { fileId, driveId } = useParams()

  const fileQuery = driveId
    ? buildSharedDriveFileOrFolderByIdQuery({ fileId, driveId })
    : buildFileOrFolderByIdQuery(fileId)
  const fileResult = useQuery(fileQuery.definition, fileQuery.options)
  const { apps, loaded: appsLoaded, failed: appsFailed } = usePointerApps()

  const handleExit = () => {
    navigate({ pathname: '..', search }, { replace: true })
  }

  const handleRevokeSuccess = () => {
    navigate(getSharingsRootRoute(pathname), { replace: true })
  }

  // A protected pointer is shared by the SHARE intent of its one owning app, with its protected ID only
  if (isProtectedPointer(fileResult.data)) {
    const externalId = getProtectedPointerId(fileResult.data)
    if (externalId && !appsLoaded && !appsFailed) return <LoaderModal />
    const owner = externalId
      ? pointerAppOf({ apps, file: fileResult.data, externalId })
      : null
    if (!owner || owner === 'ambiguous') {
      return (
        <PointerShareDialog key={fileId} unavailable onClose={handleExit} />
      )
    }
    return (
      <PointerShareDialog
        key={`${owner.app.slug}:${fileId}`}
        ownerSlug={owner.app.slug}
        file={fileResult.data}
        externalId={externalId}
        onClose={handleExit}
      />
    )
  }

  // The document of a pointer is shared by its app, never as a file
  const pointer = hasQueryBeenLoaded(fileResult)
    ? pointerAppOf({ apps, file: fileResult.data })
    : null
  if (pointer === 'ambiguous') {
    return <PointerShareDialog key={fileId} unavailable onClose={handleExit} />
  }
  if (pointer) {
    return (
      <PointerShareDialog
        key={`${pointer.app.slug}:${fileId}`}
        ownerSlug={pointer.app.slug}
        file={fileResult.data}
        onClose={handleExit}
      />
    )
  }

  const mayBePointer = Boolean(fileResult.data?.metadata?.externalId)
  // Without the apps, a file that may be a pointer is not shared as a file:
  // its document would not open for the recipients
  if (
    hasQueryBeenLoaded(fileResult) &&
    mayBePointer &&
    appsFailed &&
    !appsLoaded
  ) {
    return (
      <PointerShareDialog
        file={fileResult.data}
        unavailable
        onClose={handleExit}
      />
    )
  }

  // Until the apps are known, a pointer could be taken for a plain file
  if (
    hasQueryBeenLoaded(fileResult) &&
    fileResult.data &&
    (!mayBePointer || appsLoaded)
  ) {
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
