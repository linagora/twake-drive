import { TRASH_DIR_PATH } from '@/constants/config'

// A live folder such as /.cozy_trash_backup only shares the Bin's prefix
export const isInTrashDir = path =>
  path === TRASH_DIR_PATH || !!path?.startsWith(`${TRASH_DIR_PATH}/`)

/**
 * The "/file/:fileId" or "/file/:fileId/revision" ending of a route below
 * folderRoute, which the Drive and the trash both serve, or an empty string.
 */
export const getFilePath = (pathname, folderRoute) => {
  const childPath = pathname.slice(folderRoute.length)
  return /^\/file\/[^/]+(?:\/revision)?\/?$/.test(childPath) ? childPath : ''
}
