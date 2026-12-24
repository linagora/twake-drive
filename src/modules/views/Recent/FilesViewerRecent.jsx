import React, { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

import { isSharingShortcut } from 'cozy-client/dist/models/file'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import useHead from '@/components/useHead'
import { useCurrentFileId } from '@/hooks'
import { usePersonalRecents } from '@/hooks/usePersonalRecents'
import useRecentFiles from '@/hooks/useRecentFiles'
import {
  isTrashedDriveItem,
  isUnreadableRecent
} from '@/modules/filelist/helpers'
import FilesViewer from '@/modules/viewer/FilesViewer'

const isViewableRecent = item =>
  !isUnreadableRecent(item) &&
  item.type === 'file' &&
  !isTrashedDriveItem(item) &&
  !isSharingShortcut(item)

const RecentFilesViewer = ({ files, filesQuery }) => {
  const navigate = useNavigate()
  const fileId = useCurrentFileId()
  const { hasWriteAccess } = useSharingContext()
  const currentFile = files.find(file => file._id === fileId)

  // As in the shared drive viewer, a member who cannot write does not share.
  const isSharingDisabled = Boolean(
    currentFile?.driveId &&
    !hasWriteAccess(currentFile.dir_id, currentFile.driveId)
  )

  return (
    <FilesViewer
      files={files}
      filesQuery={filesQuery}
      onClose={() => navigate('/recent')}
      onChange={id => navigate(`/recent/file/${id}`)}
      viewerProps={{ panel: { sharing: { disabled: isSharingDisabled } } }}
    />
  )
}

const PersonalFilesViewerRecent = () => {
  const navigate = useNavigate()
  const fileId = useCurrentFileId()
  const recents = usePersonalRecents({ isVisible: isViewableRecent })
  const { data, hasMore, fetchStatus, fetchMore, lastUpdate } = recents
  const hasFailed = fetchStatus === 'failed' && !lastUpdate
  const currentFile = data.find(file => file._id === fileId)

  // FilesViewer looks a missing file up once, with the drive of the route,
  // which /recent has not: find the file in the next pages first.
  const isLookingForFile = !currentFile && hasMore && !hasFailed

  useEffect(() => {
    if (isLookingForFile && fetchStatus === 'loaded') fetchMore()
  }, [isLookingForFile, fetchStatus, fetchMore])

  // With no recent to browse, the Recent view shows the failure.
  useEffect(() => {
    if (hasFailed) navigate('/recent', { replace: true })
  }, [hasFailed, navigate])

  // A fetchMore puts the query back in loading: keep the viewer meanwhile.
  if (!lastUpdate || isLookingForFile) return <FilesViewerLoading />

  return <RecentFilesViewer files={data} filesQuery={recents} />
}

const LocalFilesViewerRecent = () => {
  const recents = useRecentFiles()

  if (recents.fetchStatus === 'loading') return <FilesViewerLoading />

  return <RecentFilesViewer files={recents.data} filesQuery={recents} />
}

const FilesViewerRecent = () => {
  useHead()

  return flag('drive.recents.enabled') ? (
    <PersonalFilesViewerRecent />
  ) : (
    <LocalFilesViewerRecent />
  )
}

export default FilesViewerRecent
