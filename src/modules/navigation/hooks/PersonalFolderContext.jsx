import React, { createContext } from 'react'
import { useSelector } from 'react-redux'

import { getDocumentFromState } from 'cozy-client/dist/store'
import { useSharingContext } from 'cozy-sharing'

import { ROOT_DIR_ID, SHAREDWITHME_DIR_ID } from '@/constants/config'
import { arePointersEnabled } from '@/modules/externalApps/pointerApps'

/** @type {import('react').Context<string | null>} */
export const PersonalFolderContext = createContext(null)

const isSharingLoaded = sharing =>
  Boolean(sharing?.allLoaded && sharing.byDocId)

const getShareIds = (sharing, id) => sharing.byDocId[id]?.sharings ?? []

const isOwnShare = (sharing, shareId) =>
  sharing.getSharingById?.(shareId)?.attributes?.owner === true

const areOwnShares = (sharing, shareIds) =>
  shareIds.every(shareId => isOwnShare(sharing, shareId))

const isLocalFolder = folder => {
  if (folder?.type !== 'directory') return false
  return !folder.driveId && !folder.trashed
}

const hasUnknownSharingReference = (folder, shareIds) => {
  const references = folder.relationships?.referenced_by?.data ?? []
  return references.some(
    ref => ref.type === 'io.cozy.sharings' && !shareIds.includes(ref.id)
  )
}

export const hasPersonalFolderAncestry = ({ folderId, getFolder, sharing }) => {
  if (!isSharingLoaded(sharing)) return false

  const visited = new Set()
  let id = folderId
  while (id) {
    if (id === SHAREDWITHME_DIR_ID || visited.has(id)) return false
    const shareIds = getShareIds(sharing, id)
    if (!areOwnShares(sharing, shareIds)) return false
    if (id === ROOT_DIR_ID) return true

    const folder = getFolder(id)
    if (!isLocalFolder(folder)) return false
    if (hasUnknownSharingReference(folder, shareIds)) return false
    visited.add(id)
    id = folder.dir_id
  }
  return false
}

export const PersonalFolderProvider = ({ folderId, children }) => {
  const sharing = useSharingContext()
  // The folder view and breadcrumb already load these documents into Drive's cache.
  const isPersonal = useSelector(
    state =>
      arePointersEnabled() &&
      hasPersonalFolderAncestry({
        folderId,
        getFolder: id => getDocumentFromState(state, 'io.cozy.files', id),
        sharing
      })
  )
  return (
    <PersonalFolderContext.Provider value={isPersonal ? folderId : null}>
      {children}
    </PersonalFolderContext.Provider>
  )
}
