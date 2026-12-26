import React, { useState, useCallback, useRef } from 'react'

import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'
import ActionsMenu from 'cozy-ui/transpiled/react/ActionsMenu'
import Divider from 'cozy-ui/transpiled/react/Divider'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { MoreButton } from '@/components/Button'
import AddMenuProvider from '@/modules/drive/AddMenu/AddMenuProvider'
import AddMenuItem from '@/modules/drive/Toolbar/components/AddMenuItem'
import DownloadButtonItem from '@/modules/drive/Toolbar/components/DownloadButtonItem'
import FavoritesItem from '@/modules/drive/Toolbar/components/FavoritesItem'
import InsideRegularFolder from '@/modules/drive/Toolbar/components/InsideRegularFolder'
import LeaveSharedDriveButtonItem from '@/modules/drive/Toolbar/components/LeaveSharedDriveButtonItem'
import DeleteItem from '@/modules/drive/Toolbar/delete/DeleteItem'
import MoveItem from '@/modules/drive/Toolbar/move/MoveItem'
import PersonalizeFolderItem from '@/modules/drive/Toolbar/personalizeFolder/PersonalizeFolderItem'
import SelectableItem from '@/modules/drive/Toolbar/selectable/SelectableItem'
import ShareItem from '@/modules/drive/Toolbar/share/ShareItem'
import NotificationPreferencesItem from '@/modules/notificationPreferences/NotificationPreferencesItem'

export const openMenu = setMenuVisible => {
  setMenuVisible(true)
}

export const closeMenu = setMenuVisible => {
  setMenuVisible(false)
}

export const toggleMenu = (menuIsVisible, setMenuVisible) => {
  if (menuIsVisible) return closeMenu(setMenuVisible)
  openMenu(setMenuVisible)
}

const MoreMenu = ({
  isDisabled,
  hasWriteAccess,
  canUpload,
  canCreateFolder,
  displayedFolder,
  folderId,
  showSelectionBar,
  isSelectionBarVisible,
  isSharedWithMe,
  isSharedDriveRecipient
}) => {
  const [menuIsVisible, setMenuVisible] = useState(false)
  const anchorRef = useRef()
  const { isMobile } = useBreakpoints()
  const { allLoaded, canLeave } = useSharingContext() // We need to wait for the sharing context to be completely loaded to avoid race conditions

  const handleToggle = useCallback(
    () => toggleMenu(menuIsVisible, setMenuVisible),
    [menuIsVisible, setMenuVisible]
  )
  const handleClose = useCallback(
    () => closeMenu(setMenuVisible),
    [setMenuVisible]
  )

  return (
    <div>
      <div ref={anchorRef}>
        <MoreButton onClick={handleToggle} disabled={isDisabled} />
      </div>
      <AddMenuProvider
        canCreateFolder={canCreateFolder}
        canUpload={canUpload}
        disabled={isDisabled}
        displayedFolder={displayedFolder}
        isSelectionBarVisible={isSelectionBarVisible}
      >
        {menuIsVisible && (
          <ActionsMenu
            open
            ref={anchorRef}
            onClose={handleClose}
            docs={[displayedFolder]}
            actions={[]}
            anchorOrigin={{
              vertical: 'bottom',
              horizontal: 'right'
            }}
          >
            {allLoaded && (
              <InsideRegularFolder
                displayedFolder={displayedFolder}
                folderId={folderId}
              >
                <ShareItem
                  displayedFolder={displayedFolder}
                  onClick={handleClose}
                />
              </InsideRegularFolder>
            )}
            <InsideRegularFolder
              displayedFolder={displayedFolder}
              folderId={folderId}
            >
              <DownloadButtonItem
                files={[displayedFolder]}
                onClick={handleClose}
              />
              <MoveItem
                displayedFolder={displayedFolder}
                hasWriteAccess={hasWriteAccess}
                onClick={handleClose}
              />
              {!isSharedDriveRecipient && (
                <PersonalizeFolderItem
                  displayedFolder={displayedFolder}
                  hasWriteAccess={hasWriteAccess}
                  onClick={handleClose}
                />
              )}
            </InsideRegularFolder>
            {isMobile && hasWriteAccess && <AddMenuItem />}
            <SelectableItem onClick={showSelectionBar} />
            {hasWriteAccess && !isSharedDriveRecipient && (
              <InsideRegularFolder
                displayedFolder={displayedFolder}
                folderId={folderId}
              >
                <FavoritesItem
                  displayedFolder={displayedFolder}
                  onClick={handleClose}
                />
              </InsideRegularFolder>
            )}
            {isMobile && flag('drive.sharing-activity.enabled') && (
              <NotificationPreferencesItem />
            )}
            {hasWriteAccess && (
              <InsideRegularFolder
                displayedFolder={displayedFolder}
                folderId={folderId}
              >
                <Divider className="u-mv-half" />
                <DeleteItem
                  displayedFolder={displayedFolder}
                  isSharedWithMe={isSharedWithMe}
                  onClick={handleClose}
                />
              </InsideRegularFolder>
            )}
            {isSharedDriveRecipient &&
              isSharedWithMe &&
              canLeave(displayedFolder._id) && (
                <LeaveSharedDriveButtonItem files={[displayedFolder]} />
              )}
          </ActionsMenu>
        )}
      </AddMenuProvider>
    </div>
  )
}

export default React.memo(MoreMenu)
