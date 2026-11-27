import { useQuery } from 'cozy-client'

import { buildFolderByPathQuery } from '@/queries'

function getClassicSharedPath({ file, isPublic, sharing }) {
  if (isPublic || file?.driveId) return null
  if (file?.class !== 'pdf' || !sharing?.allLoaded) return null
  return sharing.getSharedParentPath(file.path)
}

function getClassicSharedRootId({
  sharedPath,
  parentIsSharedRoot,
  file,
  sharedRoot
}) {
  return (
    sharedPath &&
    (parentIsSharedRoot
      ? file.dir_id
      : sharedRoot?.data?.find(folder => folder.path === sharedPath)?.id)
  )
}

export function useClassicPdfWriteAccess({
  file,
  isPublic,
  sharing,
  canWrite
}) {
  // For a nested classic share, the immediate parent may have no sharing
  // entry of its own. Look up the folder whose permissions are inherited.
  const sharedPath = getClassicSharedPath({ file, isPublic, sharing })
  const parentIsSharedRoot =
    sharedPath && file.path === `${sharedPath}/${file.name}`
  const rootQuery = buildFolderByPathQuery(sharedPath)
  const sharedRoot = useQuery(rootQuery.definition, {
    ...rootQuery.options,
    enabled: Boolean(sharedPath && !parentIsSharedRoot)
  })
  const rootId = getClassicSharedRootId({
    sharedPath,
    parentIsSharedRoot,
    file,
    sharedRoot
  })
  if (!canWrite || !sharedPath) return canWrite
  return Boolean(rootId && sharing.hasWriteAccess(rootId))
}
