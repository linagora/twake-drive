import React, { useState } from 'react'

import NotificationPreferencesDialog from '@/modules/notificationPreferences/NotificationPreferencesDialog'
import {
  DEFAULT_PREFERENCES,
  savePreferences
} from '@/modules/notificationPreferences/helpers'

const NotificationPreferencesDialogWrapper = ({ anchorEl, onClose }) => {
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES)
  const { frequency, events } = preferences.mail

  const updateMail = changes => {
    const newPreferences = {
      ...preferences,
      mail: { ...preferences.mail, ...changes }
    }
    setPreferences(newPreferences)
    savePreferences(newPreferences)
  }

  return (
    <NotificationPreferencesDialog
      anchorEl={anchorEl}
      frequency={frequency}
      events={events}
      onFrequencyChange={newFrequency =>
        updateMail({ frequency: newFrequency })
      }
      onEventChange={(eventName, isEnabled) =>
        updateMail({ events: { ...events, [eventName]: isEnabled } })
      }
      onClose={onClose}
    />
  )
}

export default NotificationPreferencesDialogWrapper
