import React, { forwardRef } from 'react'

import { Icon, Share } from '@linagora/twake-icons'
import { SharedRecipients } from 'cozy-sharing'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { navigateToModal } from '@/modules/actions/helpers'
import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import { isSharedDriveDoc } from '@/modules/shareddrives/helpers'

const share = ({
  t,
  shouldHideIfSharedDriveRecipient,
  hasWriteAccess,
  navigate,
  pathname,
  search,
  allLoaded,
  withDriveIdInModalPath,
  isViewer
}) => {
  const label = t('Files.share.cta')
  const icon = Share

  return {
    name: 'share',
    label,
    icon,
    allowInfectedFiles: false,
    displayCondition: files => {
      // If shared drive recipient:
      // - in sharing view, we hide it because it works differently
      // - in shared drive view, we show it
      if (files?.length === 1 && isSharedDriveDoc(files[0])) {
        return !shouldHideIfSharedDriveRecipient
      }

      // The app of a protected pointer shares it, and says who may: Drive only opens its SHARE intent
      // The viewer has no Share for it, neither as a button nor in its menus
      if (files?.length === 1 && isProtectedPointer(files[0])) return !isViewer

      return (
        allLoaded && // We need to wait for the sharing context to be completely loaded to avoid race conditions
        hasWriteAccess &&
        files?.length === 1
      )
    },
    action: files =>
      navigateToModal({
        navigate,
        pathname,
        search,
        files,
        path: 'share',
        withDriveIdInModalPath
      }),
    Component: forwardRef(function ShareMenuItemInMenu(props, ref) {
      const { isMobile } = useBreakpoints()

      return (
        <ActionsMenuItem {...props} ref={ref}>
          <ListItemIcon>
            <Icon icon={icon} />
          </ListItemIcon>
          <ListItemText primary={label} />
          {isMobile && props.docs ? (
            <ListItemIcon classes={{ root: 'u-w-auto' }}>
              <SharedRecipients docId={props.docs[0].id} size="small" />
            </ListItemIcon>
          ) : null}
        </ActionsMenuItem>
      )
    })
  }
}

export { share }
