import React, { useState } from 'react'

import { Icon, Setting } from '@linagora/twake-icons'
import IconButton from 'cozy-ui/transpiled/react/IconButton'
import Tooltip from 'cozy-ui/transpiled/react/Tooltip'
import { useI18n } from 'twake-i18n'

import NotificationPreferencesDialogWrapper from '@/modules/notificationPreferences/NotificationPreferencesDialogWrapper'

const NotificationPreferencesButton = () => {
  const { t } = useI18n()
  const [anchorEl, setAnchorEl] = useState(null)

  const label = t('NotificationPreferences.title')

  return (
    <>
      <Tooltip title={label}>
        <IconButton
          size="medium"
          aria-label={label}
          onClick={event => setAnchorEl(event.currentTarget)}
        >
          <Icon icon={Setting} />
        </IconButton>
      </Tooltip>
      {anchorEl !== null && (
        <NotificationPreferencesDialogWrapper
          anchorEl={anchorEl}
          onClose={() => setAnchorEl(null)}
        />
      )}
    </>
  )
}

export default NotificationPreferencesButton
