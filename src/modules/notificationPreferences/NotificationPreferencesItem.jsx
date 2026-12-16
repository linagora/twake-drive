import React from 'react'

import { Icon, Setting } from '@linagora/twake-icons'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useI18n } from 'twake-i18n'

import { useModalContext } from '@/lib/ModalContext'
import NotificationPreferencesDialogWrapper from '@/modules/notificationPreferences/NotificationPreferencesDialogWrapper'

const NotificationPreferencesItem = ({ onClick }) => {
  const { t } = useI18n()
  const { pushModal, popModal } = useModalContext()

  const handleClick = () => {
    pushModal(<NotificationPreferencesDialogWrapper onClose={popModal} />)
    onClick()
  }

  return (
    <ActionsMenuItem onClick={handleClick}>
      <ListItemIcon>
        <Icon icon={Setting} />
      </ListItemIcon>
      <ListItemText primary={t('NotificationPreferences.title')} />
    </ActionsMenuItem>
  )
}

export default NotificationPreferencesItem
