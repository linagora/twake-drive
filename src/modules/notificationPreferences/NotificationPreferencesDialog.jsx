import React from 'react'

import { FixedDialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import { useI18n } from 'twake-i18n'

import NotificationPreferencesContent from '@/modules/notificationPreferences/NotificationPreferencesContent'
import NotificationPreferencesPopover from '@/modules/notificationPreferences/NotificationPreferencesPopover'

const NotificationPreferencesDialog = ({
  anchorEl = null,
  frequency,
  events,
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
            frequency={frequency}
            events={events}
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
        frequency={frequency}
        events={events}
        onFrequencyChange={onFrequencyChange}
        onEventChange={onEventChange}
      />
    </NotificationPreferencesPopover>
  )
}

export default NotificationPreferencesDialog
