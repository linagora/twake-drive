import React, { useMemo, useRef } from 'react'
import { useSelector } from 'react-redux'

import { useClient } from 'cozy-client'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { useSyncingFakeFile } from '../useSyncingFakeFile'
import Grid from './Grid'
import { useSortedRows } from './useSortedRows'

import { useShiftSelection } from '@/hooks/useShiftSelection'
import { useFetchLoadedSharingContext } from '@/lib/LoadedSharingContext'
import { useViewSwitcherContext } from '@/lib/ViewSwitcherContext'
import { isTypingNewFolderName } from '@/modules/filelist/duck'
import { useCancelable } from '@/modules/move/hooks/useCancelable'
import RectangularSelection from '@/modules/selection/RectangularSelection'
import SelectionBar from '@/modules/selection/SelectionBar'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'
import Table from '@/modules/views/Folder/virtualized/Table'
import { makeRows, onDrop } from '@/modules/views/Folder/virtualized/helpers'
import { useSpaceScrollElement } from '@/modules/views/Space/useWatchSpaceScroll'

const FolderViewBodyContent = ({
  currentFolderId,
  actions,
  columns,
  queryResults,
  isEmpty,
  canDrag,
  withFilePath,
  driveId,
  orderProps = {
    sortOrder: {},
    setOrder: () => {}
  },
  refreshFolderContent,
  canInteractWith
}) => {
  const folderViewRef = useRef()
  // Stores the actual scroll container HTMLElement from virtuoso's scrollerRef callback.
  // This is needed because virtuosoRef.current only exposes the handle API (scrollTo, scrollBy, etc.),
  // not the DOM element required for RectangularSelection's auto-scroll functionality.
  const [scrollElement, setScrollElement] = useSpaceScrollElement()
  // Ref to store the virtuoso imperative handle (scrollTo, scrollToIndex, etc.).
  // Note: This is a plain ref and does not trigger re-renders on assignment.
  // Consumers should access virtuosoRef.current when needed (e.g., in effects
  // triggered by other state changes like highlightedItems).
  const virtuosoRef = useRef(null)

  const client = useClient()

  const { selectAll, selectedItems } = useSelectionContext()
  const fetchLoadedSharingContext = useFetchLoadedSharingContext()
  const { registerCancelable } = useCancelable()
  const { showAlert } = useAlert()
  const { viewType } = useViewSwitcherContext()
  const { t } = useI18n()
  const IsAddingFolder = useSelector(isTypingNewFolderName)
  const { sortOrder, keepQueryOrder } = orderProps

  const fetchMore = queryResults.find(query => query.hasMore)?.fetchMore

  const isSelectedItem = file => {
    return selectedItems.some(item => item._id === file._id)
  }

  const { syncingFakeFile } = useSyncingFakeFile({ isEmpty, queryResults })

  const rows = useMemo(
    () => makeRows({ queryResults, IsAddingFolder, syncingFakeFile }),
    [queryResults, IsAddingFolder, syncingFakeFile]
  )

  const sortedRows = useSortedRows({ rows, sortOrder, keepQueryOrder })

  const { setLastInteractedItem, onShiftClick } = useShiftSelection(
    {
      items: sortedRows,
      viewType,
      scrollElement
    },
    folderViewRef
  )

  const onInteractWithFile = (itemId, event) => {
    setLastInteractedItem(itemId)
    onShiftClick(itemId, event)
  }

  const dragProps = useMemo(
    () => ({
      enabled: canDrag,
      dragId: 'drag-drive',
      onDrop: onDrop({
        client,
        showAlert,
        selectAll,
        registerCancelable,
        fetchLoadedSharingContext,
        t,
        refreshFolderContent
      })
    }),
    [
      canDrag,
      client,
      showAlert,
      selectAll,
      registerCancelable,
      fetchLoadedSharingContext,
      t,
      refreshFolderContent
    ]
  )

  return (
    <div className="u-h-100 u-w-100">
      <SelectionBar actions={actions} />
      <RectangularSelection
        items={sortedRows}
        scrollContainerRef={folderViewRef}
        scrollElement={scrollElement}
        onSelectEnd={setLastInteractedItem}
      >
        {viewType === 'list' ? (
          <Table
            rows={sortedRows}
            columns={columns}
            dragProps={dragProps}
            fetchMore={fetchMore}
            isSelectedItem={isSelectedItem}
            selectedItems={selectedItems}
            currentFolderId={currentFolderId}
            withFilePath={withFilePath}
            actions={actions}
            driveId={driveId}
            ref={folderViewRef}
            virtuosoRef={virtuosoRef}
            scrollerRef={setScrollElement}
            orderProps={orderProps}
            refreshFolderContent={refreshFolderContent}
            canInteractWith={canInteractWith}
            onInteractWithFile={onInteractWithFile}
          />
        ) : (
          <Grid
            items={sortedRows}
            currentFolderId={currentFolderId}
            withFilePath={withFilePath}
            actions={actions}
            fetchMore={fetchMore}
            selectedItems={selectedItems}
            isSelectedItem={isSelectedItem}
            driveId={driveId}
            dragProps={dragProps}
            ref={folderViewRef}
            virtuosoRef={virtuosoRef}
            scrollerRef={setScrollElement}
            refreshFolderContent={refreshFolderContent}
            canInteractWith={canInteractWith}
            onInteractWithFile={onInteractWithFile}
          />
        )}
      </RectangularSelection>
    </div>
  )
}

export default FolderViewBodyContent
