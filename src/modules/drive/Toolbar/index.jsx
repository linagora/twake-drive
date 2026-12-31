import cx from 'classnames'
import PropTypes from 'prop-types'
import React from 'react'

import flag from 'cozy-flags'
import { SharedDocument, useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import styles from '@/styles/toolbar.styl'

import { BarRightOnMobile } from '@/components/Bar'
import { useDisplayedFolder, useCurrentFolderId } from '@/hooks'
import InsideRegularFolder from '@/modules/drive/Toolbar/components/InsideRegularFolder'
import MoreMenu from '@/modules/drive/Toolbar/components/MoreMenu'
import SearchButton from '@/modules/drive/Toolbar/components/SearchButton'
import ViewSwitcher from '@/modules/drive/Toolbar/components/ViewSwitcher'
import ShareButton from '@/modules/drive/Toolbar/share/ShareButton'
import SharedRecipients from '@/modules/drive/Toolbar/share/SharedRecipients'
import NotificationPreferencesButton from '@/modules/notificationPreferences/NotificationPreferencesButton'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'
import {
  isSharedDriveDoc,
  getFolderIdFromSharing
} from '@/modules/shareddrives/helpers'
import { AssistantButton } from '@/modules/views/Drive/Assistant/AssistantButton'
import { useAssistant } from '@/modules/views/Drive/Assistant/AssistantProvider'

const Toolbar = ({
  folderId,
  disabled,
  canUpload,
  canCreateFolder,
  hasWriteAccess,
  isSharedWithMe,
  showShareButton = true,
  showSharedRecipients = true,
  showMoreMenu = true
}) => {
  const { displayedFolder } = useDisplayedFolder()
  const { isMobile } = useBreakpoints()
  const assistant = useAssistant()
  const { showSelectionBar, isSelectionBarVisible } = useSelectionContext()
  const { allLoaded } = useSharingContext() // We need to wait for the sharing context to be completely loaded to avoid race conditions

  const isSharingDisabled = isSelectionBarVisible || !allLoaded
  const isSharedDriveRecipient = isSharedDriveDoc(displayedFolder)

  const moreMenuProps = {
    isDisabled: isSelectionBarVisible,
    hasWriteAccess,
    isSharedWithMe,
    canCreateFolder,
    canUpload,
    folderId,
    displayedFolder,
    showSelectionBar,
    isSelectionBarVisible,
    isSharedDriveRecipient
  }

  if (disabled) {
    return null
  }

  return (
    <div
      data-testid="fil-toolbar-files"
      className={cx(styles['fil-toolbar-files'], 'u-flex-items-center')}
      role="toolbar"
    >
      <AssistantButton {...assistant} />
      <InsideRegularFolder
        displayedFolder={displayedFolder}
        folderId={folderId}
      >
        {showSharedRecipients && <SharedRecipients />}
      </InsideRegularFolder>
      <InsideRegularFolder
        displayedFolder={displayedFolder}
        folderId={folderId}
      >
        {hasWriteAccess && showShareButton && (
          <ShareButton
            isDisabled={isSharingDisabled}
            useShortLabel={isSharedDriveRecipient}
            className="u-mr-half"
          />
        )}
      </InsideRegularFolder>
      <ViewSwitcher className="u-mr-half" />
      <BarRightOnMobile>
        {isMobile ? (
          <>
            <AssistantButton {...assistant} />
            <SearchButton />
          </>
        ) : (
          flag('drive.sharing-activity.enabled') && (
            <NotificationPreferencesButton />
          )
        )}
        {showMoreMenu && <MoreMenu {...moreMenuProps} />}
      </BarRightOnMobile>
    </div>
  )
}

Toolbar.propTypes = {
  folderId: PropTypes.string,
  disabled: PropTypes.bool,
  canUpload: PropTypes.bool,
  canCreateFolder: PropTypes.bool,
  hasWriteAccess: PropTypes.bool,
  showShareButton: PropTypes.bool,
  showSharedRecipients: PropTypes.bool,
  showMoreMenu: PropTypes.bool
}

Toolbar.defaultProps = {
  canUpload: false,
  canCreateFolder: false,
  hasWriteAccess: false
}

/**
 * Provides the Toolbar with sharing properties of the current folder.
 *
 * In views where the displayed folder is virtual (eg: Recent files, Sharings),
 * no sharing information is provided to the Toolbar.
 */
const ToolbarWithSharingContext = props => {
  const folderId = useCurrentFolderId()
  const { driveId } = props
  const { getSharingById } = useSharingContext()

  return !folderId ? (
    <Toolbar {...props} />
  ) : (
    <SharedDocument docId={folderId} driveId={driveId}>
      {sharingProps => {
        const { hasWriteAccess, isSharedWithMe } = sharingProps
        // We do not want to enable write access actions for recipient for shared drive root folder.
        const sharedDrive =
          driveId && getSharingById ? getSharingById(driveId) : null
        const sharedDriveRootId = sharedDrive
          ? getFolderIdFromSharing(sharedDrive.attributes || sharedDrive)
          : null
        const isSharedDriveRootFolder = sharedDriveRootId
          ? folderId === sharedDriveRootId
          : isSharedWithMe
        const hasWriteAccessExceptSharedDriveRootFolder = driveId
          ? hasWriteAccess && !isSharedDriveRootFolder
          : hasWriteAccess
        return (
          <Toolbar
            hasWriteAccess={hasWriteAccessExceptSharedDriveRootFolder}
            isSharedWithMe={isSharedWithMe}
            folderId={folderId}
            {...props}
          />
        )
      }}
    </SharedDocument>
  )
}

ToolbarWithSharingContext.displayName = 'ToolbarWithSharingContext'

export default ToolbarWithSharingContext
