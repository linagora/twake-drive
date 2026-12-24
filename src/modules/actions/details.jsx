import React, { forwardRef } from 'react'

import { Icon, InfoOutlined } from '@linagora/twake-icons'
import flag from 'cozy-flags'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'

import { isProtectedPointer } from '@/modules/externalApps/pointerApps'

const makeComponent = (label, icon) => {
  const Component = forwardRef((props, ref) => {
    return (
      <ActionsMenuItem {...props} ref={ref}>
        <ListItemIcon>
          <Icon icon={icon} />
        </ListItemIcon>
        <ListItemText primary={label} />
      </ActionsMenuItem>
    )
  })

  Component.displayName = 'details'

  return Component
}

export const details = ({ t, navigate, location }) => {
  const icon = InfoOutlined
  const label = t('actions.details')

  return {
    name: 'details',
    icon,
    label,
    allowInfectedFiles: false,
    displayCondition: docs =>
      flag('drive.new-file-viewer-ui.enabled') &&
      !docs.some(isProtectedPointer),
    Component: makeComponent(label, icon),
    action: () => {
      navigate(location.pathname, {
        replace: true,
        state: {
          ...location.state,
          triggerDetailPanelTime:
            (location?.state?.triggerDetailPanelTime || 0) + 1
        }
      })
    }
  }
}
