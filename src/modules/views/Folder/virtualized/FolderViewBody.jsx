import React, { useEffect, useMemo } from 'react'
import { useSelector } from 'react-redux'

import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { makeColumns, normalizeOrderProps } from '../helpers'
import { getFolderViewState } from '../hooks/getFolderViewState'
import FolderViewBodyContent from './FolderViewBodyContent'

import { EmptyWrapper } from '@/components/Error/Empty'
import Oops from '@/components/Error/Oops'
import { useThumbnailSizeContext } from '@/lib/ThumbnailSizeContext'
import FileListRowsPlaceholder from '@/modules/filelist/FileListRowsPlaceholder'
import { isTypingNewFolderName } from '@/modules/filelist/duck'
import { useScrollToTop } from '@/modules/folder/hooks/useScrollToTop'
import { useNewItemHighlightContext } from '@/modules/upload/NewItemHighlightProvider'
import AddFolderWrapper from '@/modules/views/Folder/virtualized/AddFolderWrapper'

/**
 * @param {object} props
 * @param {string} props.currentFolderId
 * @param {object | null} [props.displayedFolder]
 * @param {object[]} props.queryResults
 * @param {object[]} props.actions
 * @param {boolean} [props.canUpload]
 * @param {boolean} [props.canDrag]
 * @param {boolean} [props.withFilePath]
 * @param {(() => void) | null} [props.refreshFolderContent]
 * @param {string} [props.driveId] - Only for a shared drive
 * @param {object} props.orderProps
 * @param {(file: any) => boolean} [props.canInteractWith]
 */
const FolderViewBody = ({
  currentFolderId,
  displayedFolder,
  queryResults,
  actions,
  canUpload = true,
  canDrag,
  withFilePath = false,
  refreshFolderContent = null,
  driveId,
  orderProps,
  canInteractWith
}) => {
  const { isDesktop } = useBreakpoints()
  const IsAddingFolder = useSelector(isTypingNewFolderName)
  const { isBigThumbnail } = useThumbnailSizeContext()
  const { clearItems } = useNewItemHighlightContext()
  const { sortOrder, setOrder, isSettingsLoaded, keepQueryOrder } =
    normalizeOrderProps(orderProps)

  const { isInError, isLoading, isEmpty } = getFolderViewState({ queryResults })

  const columns = useMemo(
    () => makeColumns(isBigThumbnail, { sortable: !keepQueryOrder }),
    [isBigThumbnail, keepQueryOrder]
  )

  useScrollToTop(currentFolderId)
  // Reset the new-item-highlight tracker on folder change and on desktop /
  // mobile breakpoint transitions, matching the deps the original effect used
  // when it bundled the scroll-to-top and clearItems calls together.
  useEffect(() => {
    clearItems()
  }, [currentFolderId, isDesktop, clearItems])

  if (isLoading || !isSettingsLoaded) {
    return <FileListRowsPlaceholder />
  }

  if (isInError) {
    return <Oops />
  }

  /* TODO FolderViewBody should not have the responsability to chose
      which empty component to display. It should be done by the "view" itself.
      But adding a new prop like <FolderViewBody emptyComponent={}
      is not good enought too */
  if (isEmpty) {
    if (IsAddingFolder) {
      return (
        <AddFolderWrapper
          columns={columns}
          currentFolderId={currentFolderId}
          refreshFolderContent={refreshFolderContent}
          driveId={driveId}
        />
      )
    }

    return (
      <EmptyWrapper
        currentFolderId={currentFolderId}
        displayedFolder={displayedFolder}
        canUpload={canUpload}
        driveId={driveId}
        refreshFolderContent={refreshFolderContent}
      />
    )
  }

  return (
    <FolderViewBodyContent
      currentFolderId={currentFolderId}
      actions={actions}
      columns={columns}
      queryResults={queryResults}
      isEmpty={isEmpty}
      canDrag={canDrag}
      withFilePath={withFilePath}
      driveId={driveId}
      orderProps={{
        sortOrder,
        setOrder,
        keepQueryOrder
      }}
      refreshFolderContent={refreshFolderContent}
      canInteractWith={canInteractWith}
    />
  )
}

export default FolderViewBody
