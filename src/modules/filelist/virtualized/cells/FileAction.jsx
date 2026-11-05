import React, { forwardRef } from 'react'

import { Icon, Dots } from '@linagora/twake-icons'
import IconButton from 'cozy-ui/transpiled/react/IconButton'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import { useI18n } from 'twake-i18n'

const FileAction = forwardRef(({ disabled, onClick }, ref) => {
  const { t } = useI18n()
  return (
    <ListItemIcon>
      <IconButton
        ref={ref}
        disabled={disabled}
        aria-label={t('Toolbar.more')}
        onClick={onClick}
      >
        <Icon icon={Dots} />
      </IconButton>
    </ListItemIcon>
  )
})

FileAction.displayName = 'FileAction'

export default FileAction
