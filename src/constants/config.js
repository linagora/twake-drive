/**
  Redux constants
**/

// global variables
export const ROOT_DIR_ID = 'io.cozy.files.root-dir'
export const TRASH_DIR_ID = 'io.cozy.files.trash-dir'
export const SHAREDWITHME_DIR_ID = 'io.cozy.files.shared-with-me-dir'
export const SHARED_DRIVES_DIR_ID = 'io.cozy.files.shared-drives-dir'
export const SETTINGS_DIR_PATH = '/Settings'
export const NEXTCLOUD_FILE_ID = 'io.cozy.remote.nextcloud.files'
export const NOTIFICATION_PREFERENCES_ID = 'io.cozy.settings.notifications'
export const RECENT_FOLDER_ID = 'recent'
export const SHARINGS_VIEW_ID = 'sharings'
export const APPS_DIR_PATH = '/.cozy_apps'
export const TRASH_DIR_PATH = '/.cozy_trash'
export const KONNECTORS_DIR_PATH = '/.cozy_konnectors'
export const FILES_FETCH_LIMIT = 100
export const MAX_PAYLOAD_SIZE_IN_GB = 5
export const MAX_PAYLOAD_SIZE = MAX_PAYLOAD_SIZE_IN_GB * 1024 * 1024 * 1024
export const MAX_UPLOAD_FILE_COUNT = 500
// Keep React Router v6 behaviour until the app migrates to v7
export const ROUTER_FUTURE_FLAGS = {
  v7_startTransition: false,
  v7_relativeSplatPath: false
}
export const SHARING_TAB_WITH_ME = 'with-me'
export const SHARING_TAB_BY_ME = 'by-me'
export const SHARING_TAB_DRIVES = 'drives'
export const SHARINGS_VIEW_ROUTE = '/sharings'
export const DEFAULT_SHARINGS_VIEW_ROUTE = `${SHARINGS_VIEW_ROUTE}/${SHARING_TAB_WITH_ME}`
export const DEFAULT_UPLOAD_PROGRESS_HIDE_DELAY = 5000
