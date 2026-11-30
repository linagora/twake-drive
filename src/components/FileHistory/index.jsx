import { compareDesc, parseISO } from 'date-fns'
import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { useQuery } from 'cozy-client'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { HistoryModal } from './HistoryModal'

import {
  buildFileOrFolderByIdQuery,
  buildFileVersionsQuery,
  buildSharedDriveFileWithVersionsQuery
} from '@/queries'

// Timestamps may carry different UTC offsets and fraction lengths, so they are
// compared as instants rather than as strings.
const sortByMostRecent = versions =>
  [...versions].sort((a, b) =>
    compareDesc(parseISO(a.updated_at), parseISO(b.updated_at))
  )

const FileHistory = () => {
  const { fileId, driveId } = useParams()
  const navigate = useNavigate()
  const { showAlert } = useAlert()
  const { t } = useI18n()
  const [openedAt] = useState(() => Date.now())

  const fileQuery = driveId
    ? buildSharedDriveFileWithVersionsQuery({ fileId, driveId })
    : buildFileOrFolderByIdQuery(fileId)
  const {
    data: file,
    fetchStatus: fileFetchStatus,
    lastFetch: fileLastFetch,
    lastErrorUpdate: fileLastErrorUpdate
  } = useQuery(fileQuery.definition, fileQuery.options)
  // Only the answer of this opening is trusted for a drive file, so the
  // history closes rather than staying blank when that answer is an error.
  const hasDriveFileFailed =
    !!driveId && fileFetchStatus === 'failed' && fileLastErrorUpdate >= openedAt

  useEffect(() => {
    if (!hasDriveFileFailed) return
    showAlert({ message: t('History.loadError'), severity: 'error' })
    navigate('..')
  }, [hasDriveFileFailed, navigate, showAlert, t])

  // The versions of a drive file live on the owner's instance: they come
  // with the file fetched through the drive, not from the member's database.
  const revisionsQuery = buildFileVersionsQuery(fileId)
  const { data: instanceRevisions, fetchStatus: instanceRevisionsFetchStatus } =
    useQuery(revisionsQuery.definition, {
      ...revisionsQuery.options,
      enabled: revisionsQuery.options.enabled && !driveId
    })

  if (fileFetchStatus !== 'loaded') return null
  // Without realtime events for drive files, versions cached from a previous
  // opening may be gone: none is offered before the drive answers again.
  if (driveId && fileLastFetch < openedAt) return null

  return (
    <HistoryModal
      file={file}
      revisions={
        driveId
          ? sortByMostRecent(file.old_versions?.data ?? [])
          : sortByMostRecent(instanceRevisions ?? [])
      }
      revisionsFetchStatus={
        driveId ? fileFetchStatus : instanceRevisionsFetchStatus
      }
    />
  )
}

export default FileHistory
