import React, { forwardRef } from 'react'

import { Icon, Download } from '@linagora/twake-icons'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'

import { downloadFiles } from './utils'

import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import { isSharedDriveDoc } from '@/modules/shareddrives/helpers'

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
  Component.displayName = 'Download'

  return Component
}

export const download = ({
  client,
  t,
  showAlert,
  shouldHideIfSharedDriveRecipient,
  isSelectAll,
  displayedFolder,
  folderItems
}) => {
  const label = t('SelectionBar.download')
  const icon = Download
  const archiveFolder = isSelectAll ? displayedFolder : null

  return {
    name: 'download',
    label,
    icon,
    allowInfectedFiles: false,
    displayCondition: files => {
      if (
        files.some(isProtectedPointer) ||
        (archiveFolder &&
          (isProtectedPointer(archiveFolder) ||
            folderItems?.some(isProtectedPointer)))
      ) {
        return false
      }
      // For sharing tab where we can see multiple shared folders as
      // recipient, disable download because we cannot download different
      // shared folders at the same time.
      if (
        shouldHideIfSharedDriveRecipient &&
        files.length > 1 &&
        files.some(file => isSharedDriveDoc(file))
      ) {
        return false
      }
      // An archive is built in the drive of its first file only.
      const isFromOneDrive = files.every(
        file => file.driveId === files[0].driveId
      )
      return files.length > 0 && isFromOneDrive
    },
    action: files => {
      return downloadFiles(client, archiveFolder ? [archiveFolder] : files, {
        showAlert,
        t
      })
    },
    Component: makeComponent(label, icon)
  }
}
