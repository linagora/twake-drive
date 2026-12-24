import React, { useEffect, useRef } from 'react'

import Button from 'cozy-ui/transpiled/react/Buttons'
import {
  DialogCloseButton,
  useCozyDialog
} from 'cozy-ui/transpiled/react/CozyDialogs'
import {
  DialogActions,
  DialogContent,
  DialogTitle
} from 'cozy-ui/transpiled/react/Dialog'
import Popover from 'cozy-ui/transpiled/react/Popover'
import { useI18n } from 'twake-i18n'

const NotificationPreferencesPopover = ({ anchorEl, children, onClose }) => {
  const { t } = useI18n()
  const popoverActionsRef = useRef(null)
  const { dialogTitleProps, dialogContentProps, dialogActionsProps } =
    useCozyDialog({
      open: true,
      size: 'medium',
      componentsProps: {
        dialogContent: { className: 'u-pt-0' },
        dialogActions: { className: 'u-mv-1-half' }
      },
      onClose
    })

  // The popover is positioned once, when it opens, before its content is loaded
  useEffect(() => {
    popoverActionsRef.current?.updatePosition()
  }, [children])

  return (
    <Popover
      open
      action={popoverActionsRef}
      anchorEl={anchorEl}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      PaperProps={{
        role: 'dialog',
        'aria-labelledby': dialogTitleProps.id,
        style: { width: 544 }
      }}
      onClose={onClose}
    >
      <DialogCloseButton onClick={onClose} />
      <DialogTitle {...dialogTitleProps}>
        {t('NotificationPreferences.title')}
      </DialogTitle>
      <DialogContent {...dialogContentProps}>{children}</DialogContent>
      <DialogActions {...dialogActionsProps}>
        <Button label={t('NotificationPreferences.done')} onClick={onClose} />
      </DialogActions>
    </Popover>
  )
}

export default NotificationPreferencesPopover
