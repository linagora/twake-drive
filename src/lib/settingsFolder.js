import { SETTINGS_DIR_PATH } from '@/constants/config'

export const SETTINGS_FOLDER_FLAG = 'home.wallpaper-personalization.enabled'

export const isSettingsFolder = folder =>
  folder.path === SETTINGS_DIR_PATH ||
  Boolean(folder.path?.startsWith(`${SETTINGS_DIR_PATH}/`))

export const makeSettingsFolderIds = folders =>
  new Set(folders.filter(isSettingsFolder).map(folder => folder._id))

export const isInFolders = (folderIds, file) =>
  Boolean(folderIds?.has(file.dir_id))
