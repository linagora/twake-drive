import cx from 'classnames'
import React, {
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  useState
} from 'react'

import VirtualizedGridList from 'cozy-ui/transpiled/react/GridList/Virtualized'

import GridItem from './GridItem'
import GridWrapper from './GridWrapper'
import CustomDragLayer from './dnd/CustomDragLayer'
import GridScroller from './dnd/GridScroller'

import gridStyles from '@/styles/folder-view.styl'

import RightClickFileMenu from '@/components/RightClick/RightClickFileMenu'
import AddFolder from '@/modules/filelist/AddFolder'
import { GridFileWithSelection as GridFile } from '@/modules/filelist/virtualized/GridFile'
import useScrollToHighlightedItem from '@/modules/views/Folder/virtualized/useScrollToHighlightedItem'

const components = {
  Scroller: GridScroller,
  List: GridWrapper,
  Item: GridItem
}

const Grid = forwardRef(
  (
    {
      items,
      actions,
      withFilePath = false,
      refreshFolderContent,
      isSharingContextEmpty,
      isSharingShortcut = null,
      isReferencedByShareInSharingContext,
      sharingsValue,
      fetchMore,
      dragProps,
      currentFolderId,
      driveId,
      selectedItems,
      isSelectedItem,
      canInteractWith,
      virtuosoRef: parentVirtuosoRef,
      scrollerRef,
      onInteractWithFile
    },
    ref
  ) => {
    const internalVirtuosoRef = useRef(null)
    const virtuosoRef = parentVirtuosoRef || internalVirtuosoRef
    const [itemsInDropProcess, setItemsInDropProcess] = useState([])

    const itemRenderer = useCallback(
      (file, { isOver }) => (
        <>
          {file.type != 'tempDirectory' ? (
            <RightClickFileMenu key={file?._id} doc={file} actions={actions}>
              <GridFile
                key={file?._id}
                attributes={file}
                withSelectionCheckbox={false}
                withFilePath={withFilePath}
                actions={actions}
                refreshFolderContent={refreshFolderContent}
                isInSyncFromSharing={
                  !isSharingContextEmpty &&
                  isSharingShortcut?.(file) &&
                  isReferencedByShareInSharingContext(file, sharingsValue)
                }
                isOver={isOver}
                canInteractWith={canInteractWith}
                onInteractWithFile={onInteractWithFile}
              />
            </RightClickFileMenu>
          ) : (
            <AddFolder
              currentFolderId={currentFolderId}
              refreshFolderContent={refreshFolderContent}
              driveId={driveId}
            />
          )}
        </>
      ),
      [
        actions,
        withFilePath,
        refreshFolderContent,
        isSharingContextEmpty,
        isSharingShortcut,
        isReferencedByShareInSharingContext,
        sharingsValue,
        onInteractWithFile,
        currentFolderId,
        driveId,
        canInteractWith
      ]
    )

    const gridContext = useMemo(
      () => ({
        actions,
        selectedItems,
        isSelectedItem,
        dragProps,
        itemRenderer,
        itemsInDropProcess,
        setItemsInDropProcess,
        items
      }),
      [
        actions,
        selectedItems,
        isSelectedItem,
        dragProps,
        itemRenderer,
        itemsInDropProcess,
        items
      ]
    )

    useScrollToHighlightedItem(virtuosoRef, items)

    return (
      <div
        className={cx('u-h-100', gridStyles['fil-folder-body-grid-scroller'])}
        ref={ref}
        tabIndex={0}
        style={{ outline: 'none' }}
      >
        {dragProps?.dragId && <CustomDragLayer dragId={dragProps.dragId} />}
        <VirtualizedGridList
          ref={virtuosoRef}
          scrollerRef={scrollerRef}
          components={components}
          items={items}
          endReached={fetchMore}
          context={gridContext}
        />
      </div>
    )
  }
)

Grid.displayName = 'Grid'

export default React.memo(Grid)
