import logger from '@/lib/logger'

export const DEFAULT_PREFERENCES = {
  mail: {
    frequency: 'instant',
    events: {
      'drive.item.opened': true,
      'drive.item.downloaded': true,
      'drive.file.updated': false,
      'drive.file.created': false,
      'drive.folder.created': false
    }
  }
}

export const savePreferences = preferences => {
  logger.info('Notification preferences to save', preferences)
}
