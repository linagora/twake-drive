import React, { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { useParams } from 'react-router-dom'

import { useClient, useQuery } from 'cozy-client'
import { getDocumentFromState } from 'cozy-client/dist/store'
import { useSharingContext } from 'cozy-sharing'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import AppIcon from 'cozy-ui-plus/dist/AppIcon'
import { useI18n } from 'twake-i18n'

import {
  NOLONGERSHARED_DIR_ID,
  ROOT_DIR_ID,
  SHAREDWITHME_DIR_ID,
  TRASH_DIR_ID
} from '@/constants/config'
import { displayedFolderOrRootFolder } from '@/hooks/helpers'
import useCurrentFolderId from '@/hooks/useCurrentFolderId'
import {
  buildPointerURL,
  creatablePointerApps
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { makeOwnedDriveLookup } from '@/modules/paste'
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

const hasSharingReference = folder =>
  (folder.relationships?.referenced_by?.data ?? []).some(
    ref => ref.type === 'io.cozy.sharings'
  )

const EXPOSED_DIR_IDS = [SHAREDWITHME_DIR_ID, NOLONGERSHARED_DIR_ID]

const isExposed = ({ id, folder }, byDocId) =>
  EXPOSED_DIR_IDS.includes(id) ||
  Boolean(byDocId[id]) ||
  Boolean(folder && hasSharingReference(folder))

/**
 * The folder and its parents up to the root, or up to the first one that is a
 * drive. Null when a parent is not in the cache or the parents loop.
 */
const pathToRootOrDrive = ({ folderId, getFolder, isSharedDrive }) => {
  const links = []
  let id = folderId
  while (id && !links.some(link => link.id === id)) {
    if (isSharedDrive(id)) return { links, inDrive: true }
    if (id === ROOT_DIR_ID) return { links: [...links, { id }], inDrive: false }

    const folder = getFolder(id)
    if (!folder) return null
    links.push({ id, folder })
    id = folder.dir_id
  }
  return null
}

/**
 * Whether a pointer created from the folder is filed in it: the stack files
 * the pointer of a folder exposed by a sharing, a link, Shared with me or No
 * longer shared, or under one, in the folder of the app. A folder of a drive
 * keeps creation.
 */
const isCreationFolder = ({ folderId, getFolder, sharingContext }) => {
  if (!sharingContext?.allLoaded || !sharingContext.byDocId) return false

  const path = pathToRootOrDrive({
    folderId,
    getFolder,
    isSharedDrive: id => Boolean(sharingContext.isSharedDrive?.(id))
  })
  if (!path) return false
  return (
    path.inDrive ||
    !path.links.some(link => isExposed(link, sharingContext.byDocId))
  )
}

const idOf = folder => folder?._id ?? folder?.id

const ownerInstance = sharing =>
  sharing?.members?.find(member => member.status === 'owner')?.instance

// The folder view and breadcrumb already load the parents into Drive's cache
const useIsCreationPlace = ({ displayedFolder, isSharedDrive }) => {
  const sharingContext = useSharingContext()
  const creationFolder = displayedFolderOrRootFolder(displayedFolder)
  return useSelector(state =>
    isSharedDrive
      ? Boolean(idOf(displayedFolder))
      : isCreationFolder({
          folderId: idOf(creationFolder),
          getFolder: id =>
            id === displayedFolder?._id
              ? displayedFolder
              : getDocumentFromState(state, 'io.cozy.files', id),
          sharingContext
        })
  )
}

/**
 * Where an app creates a document from the displayed folder: the host of the
 * instance, null when creation is not offered there, and the shared drive.
 */
const useCreationTarget = displayedFolder => {
  const { driveId } = useParams()
  const client = useClient()
  const sharedDriveId = driveId ?? displayedFolder?.driveId
  const isSharedDrive =
    Boolean(sharedDriveId) || isSharedDriveDoc(displayedFolder)
  const sharingQuery = buildSharedDriveIdQuery({ driveId: sharedDriveId })
  // Read only: the folder view loads the drive under the same alias, and a
  // refetch failing from here would replace it with an error page
  const { data: sharing } = useQuery(sharingQuery.definition, {
    ...sharingQuery.options,
    enabled: false
  })
  const isCreationPlace = useIsCreationPlace({
    displayedFolder,
    isSharedDrive
  })

  // The document and its pointer go to the instance that owns the drive, in
  // the folder shown: not known yet, nothing to offer
  const instance = isCreationPlace
    ? hostOf(
        isSharedDrive ? ownerInstance(sharing) : client.getStackClient().uri
      )
    : null
  return { instance, isSharedDrive, sharedDriveId }
}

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
        // Unknown would hide every creation entry: name no drive instead
        if (!cancelled) setFound({ path, sharedPaths, driveId: null })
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
  const { t } = useI18n()
  const { showAlert } = useAlert()
  const folderId = useCurrentFolderId()
  const { apps } = usePointerApps()
  const { instance, isSharedDrive, sharedDriveId } =
    useCreationTarget(displayedFolder)
  const ownedDriveId = useOwnedDriveId(
    displayedFolder,
    !isSharedDrive && apps.length > 0
  )
  // Until the folder of the address is read, its fallback is the root: the
  // document would be filed there instead. The root and the trash file at the
  // root anyway.
  const isFolderUnknown =
    !displayedFolder && ![null, ROOT_DIR_ID, TRASH_DIR_ID].includes(folderId)

  if (isFolderUnknown || ownedDriveId === undefined || !instance) return null

  return creatablePointerApps(apps).map(({ app, route }) => {
    const folder = displayedFolderOrRootFolder(displayedFolder)
    const href = buildPointerURL({
      app,
      path: route.create,
      values: {
        instance,
        dirId: folder._id ?? folder.id,
        driveId: (isSharedDrive ? sharedDriveId : ownedDriveId) ?? ''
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
