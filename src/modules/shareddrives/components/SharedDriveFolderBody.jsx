import React from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate, useLocation, useParams } from 'react-router-dom'

import { useClient } from 'cozy-client'
import { useSharingContext } from 'cozy-sharing'
import { makeActions } from 'cozy-ui/transpiled/react/ActionsMenu/Actions'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { EmptyDrive } from '@/components/Error/Empty'
import { useModalContext } from '@/lib/ModalContext'
import {
  download,
  infos,
  versions,
  rename,
  trash,
  hr,
  summariseByAI
} from '@/modules/actions'
import { duplicateTo } from '@/modules/actions/components/duplicateTo'
import { moveTo } from '@/modules/actions/components/moveTo'
import { FolderBody } from '@/modules/folder/components/FolderBody'

const SharedDriveFolderBody = ({
  folderId,
  queryResults,
  refreshFolderContent
}) => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const client = useClient()
  const { driveId } = useParams()
  const { t } = useI18n()
  const { isOwner, byDocId, hasWriteAccess, refresh } = useSharingContext()
  const { isMobile } = useBreakpoints()
  const { showAlert } = useAlert()
  const dispatch = useDispatch()
  const { pushModal, popModal } = useModalContext()

  const canWriteToCurrentFolder = hasWriteAccess(folderId, driveId)

  const actionsOptions = {
    client,
    t,
    pathname,
    isOwner,
    isMobile,
    driveId,
    hasWriteAccess: canWriteToCurrentFolder,
    byDocId,
    dispatch,
    canMove: canWriteToCurrentFolder,
    canDuplicate: canWriteToCurrentFolder,
    navigate,
    showAlert,
    pushModal,
    popModal,
    refresh
  }
  const actions = makeActions(
    [
      download,
      hr,
      summariseByAI,
      hr,
      rename,
      moveTo,
      duplicateTo,
      infos,
      hr,
      versions,
      hr,
      trash
    ],
    actionsOptions
  )

  return (
    <FolderBody
      folderId={folderId}
      queryResults={queryResults}
      actions={actions}
      withFilePath={false}
      driveId={driveId}
      refreshFolderContent={refreshFolderContent}
      renderEmptyComponent={() => (
        <EmptyDrive canUpload={canWriteToCurrentFolder} />
      )}
    />
  )
}

export { SharedDriveFolderBody }
