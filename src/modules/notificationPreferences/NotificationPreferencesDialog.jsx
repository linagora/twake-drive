import React from 'react'

import { FixedDialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import { useI18n } from 'twake-i18n'

import NotificationPreferencesContent from '@/modules/notificationPreferences/NotificationPreferencesContent'
import NotificationPreferencesPopover from '@/modules/notificationPreferences/NotificationPreferencesPopover'

const NotificationPreferencesDialog = ({
  anchorEl = null,
  isLoaded,
  hasLoadingFailed,
  frequency,
  events,
  onRetry,
  onFrequencyChange,
  onEventChange,
  onClose
}) => {
  const { t } = useI18n()

  if (anchorEl === null) {
    return (
      <FixedDialog
        open
        size="medium"
        title={t('NotificationPreferences.title')}
        content={
          <NotificationPreferencesContent
            isLoaded={isLoaded}
            hasLoadingFailed={hasLoadingFailed}
            frequency={frequency}
            events={events}
            onRetry={onRetry}
            onFrequencyChange={onFrequencyChange}
            onEventChange={onEventChange}
          />
        }
        onClose={onClose}
      />
    )
  }

  return (
    <NotificationPreferencesPopover anchorEl={anchorEl} onClose={onClose}>
      <NotificationPreferencesContent
        isLoaded={isLoaded}
        hasLoadingFailed={hasLoadingFailed}
        frequency={frequency}
        events={events}
        onRetry={onRetry}
        onFrequencyChange={onFrequencyChange}
        onEventChange={onEventChange}
      />
    </NotificationPreferencesPopover>
  )
}

export default NotificationPreferencesDialog
