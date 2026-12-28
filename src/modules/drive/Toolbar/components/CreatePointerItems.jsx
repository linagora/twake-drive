import React from 'react'
import { useParams } from 'react-router-dom'

import { useClient, useQuery } from 'cozy-client'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import AppIcon from 'cozy-ui-plus/dist/AppIcon'
import { useI18n } from 'twake-i18n'

import { ROOT_DIR_ID, TRASH_DIR_ID } from '@/constants/config'
import { displayedFolderOrRootFolder } from '@/hooks/helpers'
import useCurrentFolderId from '@/hooks/useCurrentFolderId'
import {
  buildPointerURL,
  creatablePointerApps
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { isSharedDriveDoc } from '@/modules/shareddrives/helpers'
import { buildSharedDriveIdQuery } from '@/queries'

// Null for a URL without a usable host
const hostOf = url => {
  try {
    return new URL(url).host || null
  } catch {
    return null
  }
}

/**
 * One "create" entry per app whose manifest declares a pointer it creates: the
 * app, at its client URL, creates the document and has its pointer written in
 * the displayed folder.
 */
const CreatePointerItems = ({ displayedFolder, isReadOnly, onClick }) => {
  const { driveId } = useParams()
  const client = useClient()
  const { t } = useI18n()
  const { showAlert } = useAlert()
  const folderId = useCurrentFolderId()
  const sharedDriveId = driveId ?? displayedFolder?.driveId
  const isSharedDrive =
    Boolean(sharedDriveId) || isSharedDriveDoc(displayedFolder)
  const { apps } = usePointerApps()
  const sharingQuery = buildSharedDriveIdQuery({ driveId: sharedDriveId })
  // Read only: the folder view loads the drive under the same alias, and a
  // refetch failing from here would replace it with an error page
  const { data: sharing } = useQuery(sharingQuery.definition, {
    ...sharingQuery.options,
    enabled: false
  })

  // The document and its pointer go to the instance that owns the drive, in
  // the folder shown: not known yet, nothing to offer
  const instance = hostOf(
    isSharedDrive
      ? sharing?.members?.find(member => member.status === 'owner')?.instance
      : client.getStackClient().uri
  )
  const sharedDirId = displayedFolder?._id ?? displayedFolder?.id
  // Until the folder of the address is read, its fallback is the root: the
  // document would be filed there instead. The root and the trash file at the
  // root anyway.
  const isFolderUnknown =
    !displayedFolder && ![null, ROOT_DIR_ID, TRASH_DIR_ID].includes(folderId)

  if (isFolderUnknown || !instance || (isSharedDrive && !sharedDirId))
    return null

  return creatablePointerApps(apps).map(({ app, route }) => {
    const folder = displayedFolderOrRootFolder(displayedFolder)
    const href = buildPointerURL({
      app,
      path: route.create,
      values: {
        instance,
        dirId: folder._id ?? folder.id
      }
    })
    if (!href) return null
    const handleClick = () => {
      if (isReadOnly) {
        showAlert({
          message: t(
            'AddMenu.readOnlyFolder',
            'This is a read-only folder. You cannot perform this action.'
          ),
          severity: 'warning',
          duration: 4000
        })
        onClick()
        return
      }
      window.location.href = href
    }

    return (
      <ActionsMenuItem key={`${app.slug}-${route.mime}`} onClick={handleClick}>
        <ListItemIcon>
          <AppIcon app={app} className="u-w-1 u-h-1" />
        </ListItemIcon>
        <ListItemText primary={app.name ?? app.slug} />
      </ActionsMenuItem>
    )
  })
}

export default CreatePointerItems
