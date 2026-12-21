import React, { useState } from 'react'

import { hasQueryBeenLoaded, useClient, useQuery } from 'cozy-client'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import NotificationPreferencesDialog from '@/modules/notificationPreferences/NotificationPreferencesDialog'
import {
  applyMailChanges,
  fetchPreferences,
  saveMailChanges
} from '@/modules/notificationPreferences/helpers'
import { buildNotificationPreferencesQuery } from '@/queries'

const NotificationPreferencesDialogWrapper = ({ anchorEl, onClose }) => {
  const client = useClient()
  const { t } = useI18n()
  const { showAlert } = useAlert()
  const [pendingChanges, setPendingChanges] = useState([])

  const preferencesQuery = buildNotificationPreferencesQuery()
  const preferencesResult = useQuery(
    preferencesQuery.definition,
    preferencesQuery.options
  )

  const isLoaded = Boolean(hasQueryBeenLoaded(preferencesResult))
  const hasLoadingFailed =
    !isLoaded && preferencesResult.fetchStatus === 'failed'
  const mail = isLoaded
    ? pendingChanges.reduce(applyMailChanges, preferencesResult.data.mail)
    : null

  const updateMail = async changes => {
    setPendingChanges(current => [...current, changes])
    const isSaved = await saveMailChanges(client, changes)
    setPendingChanges(current => current.filter(change => change !== changes))
    if (!isSaved) {
      showAlert({
        message: t('NotificationPreferences.saveError'),
        severity: 'error'
      })
    }
  }

  return (
    <NotificationPreferencesDialog
      anchorEl={anchorEl}
      isLoaded={isLoaded}
      hasLoadingFailed={hasLoadingFailed}
      frequency={mail?.frequency}
      events={mail?.events}
      onRetry={() => fetchPreferences(client)}
      onFrequencyChange={frequency => updateMail({ frequency })}
      onEventChange={(eventName, isEnabled) =>
        updateMail({ events: { [eventName]: isEnabled } })
      }
      onClose={onClose}
    />
  )
}

export default NotificationPreferencesDialogWrapper
