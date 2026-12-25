import React, { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { useClient, useQuery } from 'cozy-client'
import { useSharingContext } from 'cozy-sharing'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import AppIcon from 'cozy-ui-plus/dist/AppIcon'
import { useI18n } from 'twake-i18n'

import { displayedFolderOrRootFolder } from '@/hooks/helpers'
import {
  buildPointerURL,
  creatablePointerApps
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { makeOwnedDriveLookup } from '@/modules/paste'
import { isSharedDriveDoc } from '@/modules/shareddrives/helpers'
import { buildSharedDriveIdQuery } from '@/queries'

/**
 * The drive the user owns around the folder, which My Drive shows without its
 * driveId: undefined while unknown, null outside an owned drive.
 */
const useOwnedDriveId = (folder, enabled) => {
  const client = useClient()
  const { sharedPaths, getSharingForSelf } = useSharingContext()
  const [found, setFound] = useState(null)
  const path = folder?.path

  useEffect(() => {
    if (!enabled || !path) return
    let cancelled = false
    const find = async () => {
      const findOwnedDrive = makeOwnedDriveLookup(client, {
        sharedPaths,
        getSharingForSelf
      })
      try {
        // The document goes inside the folder, so the folder itself can be the root
        const item = await findOwnedDrive(folder, `${path}/`)
        if (!cancelled) {
          setFound({ path, sharedPaths, driveId: item.driveId ?? null })
        }
      } catch {
        // Left unknown: a document created outside its drive is lost to it
      }
    }
    find()
    return () => {
      cancelled = true
    }
  }, [client, sharedPaths, getSharingForSelf, folder, path, enabled])

  if (!enabled || !path) return null
  // An answer found before the sharings changed may miss a drive
  return found?.path === path && found.sharedPaths === sharedPaths
    ? found.driveId
    : undefined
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
  const sharedDriveId = driveId ?? displayedFolder?.driveId
  const isSharedDrive =
    Boolean(sharedDriveId) || isSharedDriveDoc(displayedFolder)
  const { apps } = usePointerApps()
  const sharingQuery = buildSharedDriveIdQuery({ driveId: sharedDriveId })
  const { data: sharing } = useQuery(sharingQuery.definition, {
    ...sharingQuery.options,
    enabled: sharingQuery.options.enabled && apps.length > 0
  })
  const ownedDriveId = useOwnedDriveId(
    displayedFolder,
    !isSharedDrive && apps.length > 0
  )
  if (ownedDriveId === undefined) return null

  // The document and its pointer go to the instance that owns the drive, in
  // the folder shown: not known yet, nothing to offer
  const sharedDriveOwner = sharing?.members?.find(
    member => member.status === 'owner'
  )?.instance
  const sharedDirId = displayedFolder?._id ?? displayedFolder?.id
  if (isSharedDrive && !(sharedDriveOwner && sharedDirId)) return null

  return creatablePointerApps(apps).map(({ app, route }) => {
    const folder = displayedFolderOrRootFolder(displayedFolder)
    const href = buildPointerURL(app, route.create, {
      instance: new URL(
        isSharedDrive ? sharedDriveOwner : client.getStackClient().uri
      ).host,
      dirId: folder._id ?? folder.id,
      driveId: (isSharedDrive ? sharedDriveId : ownedDriveId) ?? ''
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
