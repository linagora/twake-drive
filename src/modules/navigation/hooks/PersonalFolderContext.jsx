import React, { createContext } from 'react'
import { useSelector } from 'react-redux'

import { getDocumentFromState } from 'cozy-client/dist/store'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'

import { ROOT_DIR_ID, SHAREDWITHME_DIR_ID } from '@/constants/config'

/** @type {import('react').Context<string | null>} */
export const PersonalFolderContext = createContext(null)

export const hasPersonalFolderAncestry = ({ folderId, getFolder, sharing }) => {
  if (!sharing?.allLoaded || !sharing.byDocId) return false

  const visited = new Set()
  let id = folderId
  while (id) {
    if (id === SHAREDWITHME_DIR_ID || visited.has(id)) return false
    const shareIds = sharing.byDocId[id]?.sharings ?? []
    if (
      !shareIds.every(
        shareId => sharing.getSharingById?.(shareId)?.attributes?.owner === true
      )
    ) {
      return false
    }
    if (id === ROOT_DIR_ID) return true

    const folder = getFolder(id)
    if (folder?.type !== 'directory' || folder.driveId || folder.trashed) {
      return false
    }
    const references = folder.relationships?.referenced_by?.data ?? []
    if (
      references.some(
        ref => ref.type === 'io.cozy.sharings' && !shareIds.includes(ref.id)
      )
    ) {
      return false
    }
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
      Boolean(flag('drive.docs-v2.enabled')) &&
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
