import React from 'react'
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
 * The host of the instance where an app creates a document from the displayed
 * folder, or null when creation is not offered there.
 */
const useCreationInstance = displayedFolder => {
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
  const isCreationPlace = useIsCreationPlace({ displayedFolder, isSharedDrive })

  // The document and its pointer go to the instance that owns the drive, in
  // the folder shown: not known yet, nothing to offer
  if (!isCreationPlace) return null
  return hostOf(
    isSharedDrive ? ownerInstance(sharing) : client.getStackClient().uri
  )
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
  const instance = useCreationInstance(displayedFolder)
  // Until the folder of the address is read, its fallback is the root: the
  // document would be filed there instead. The root and the trash file at the
  // root anyway.
  const isFolderUnknown =
    !displayedFolder && ![null, ROOT_DIR_ID, TRASH_DIR_ID].includes(folderId)

  if (isFolderUnknown || !instance) return null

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
