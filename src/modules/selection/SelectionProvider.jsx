import React, {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback
} from 'react'
import { useLocation } from 'react-router-dom'

import { isUnreadableRecent } from '@/modules/filelist/helpers'
import { useOptionalNewItemHighlightContext } from '@/modules/upload/NewItemHighlightProvider'

const omitUnreadableRecents = selection =>
  Object.fromEntries(
    Object.entries(selection).filter(([, item]) => !isUnreadableRecent(item))
  )

const isEveryItemSelected = (items, selection) =>
  items.every(
    item => isUnreadableRecent(item) || selection[item._id] !== undefined
  )

const replaceSelectedItems = (selection, items) => {
  const itemsById = new Map(items.map(item => [item._id, item]))
  return Object.fromEntries(
    Object.entries(selection).map(([id, item]) => [
      id,
      itemsById.get(id) ?? item
    ])
  )
}

/**
 * @typedef TSelectionContext
 * @property {Function} showSelectionBar Show the SelectionBar
 * @property {Function} hideSelectionBar Hide the SelectionBar
 * @property {boolean} isSelectionBarVisible Whether the SelectionBar is visible or not
 * @property {Array} selectedItems List of selected items
 * @property {Function} toggleSelectedItem Select an item if it is already selected, otherwise deselect it
 * @property {Function} deselectItems Deselect the given items, and hide the SelectionBar when none is left selected
 * @property {Function} isItemSelected Find out if an item is selected by its id
 * @property {boolean} isSelectAll Whether all the items are selected or not
 * @property {Function} toggleSelectAllItems Toggle selects all items
 * @property {Function} selectAll Select all items
 * @property {Function} clearSelection Clear all the selected items
 * @property {Function} refreshSelectedItems Replace the selected items with their refreshed version among the given items
 */

/** @type {import('react').Context<TSelectionContext>} */
const SelectionContext = createContext()

const SelectionRouteCleaner = ({ onLocationChange }) => {
  const location = useLocation()

  useEffect(() => {
    onLocationChange()
  }, [location, onLocationChange])

  return null
}

/**
 * This provider allows you to manage item selection
 */
const SelectionProvider = ({
  children,
  clearOnLocationChange = true,
  selection,
  onSelectionChange
}) => {
  const [internalSelectedItems, setInternalSelectedItems] = useState({})
  const [isSelectionBarOpen, setSelectionBarOpen] = useState(false)
  const [isSelectAll, setIsSelectAll] = useState(false)
  const selectedItems = useMemo(
    () => omitUnreadableRecents(selection ?? internalSelectedItems),
    [selection, internalSelectedItems]
  )
  const selectedItemsRef = useRef(selectedItems)
  const isControlledRef = useRef(selection !== undefined)
  const onSelectionChangeRef = useRef(onSelectionChange)
  useLayoutEffect(() => {
    selectedItemsRef.current = selectedItems
    isControlledRef.current = selection !== undefined
    onSelectionChangeRef.current = onSelectionChange
  }, [selectedItems, selection, onSelectionChange])

  const setSelectedItems = useCallback(nextSelection => {
    const resolvedSelection = omitUnreadableRecents(
      typeof nextSelection === 'function'
        ? nextSelection(selectedItemsRef.current)
        : nextSelection
    )

    selectedItemsRef.current = resolvedSelection

    if (!isControlledRef.current) {
      setInternalSelectedItems(resolvedSelection)
    }
    onSelectionChangeRef.current?.(Object.values(resolvedSelection))
  }, [])

  // A refresh can turn a selected file into a recent the user can no longer
  // read, which leaves the selection, or bring a row that is not selected.
  const refreshSelectedItems = useCallback(
    items => {
      const refreshedSelection = omitUnreadableRecents(
        replaceSelectedItems(selectedItemsRef.current, items)
      )
      setIsSelectAll(
        wasSelectAll =>
          wasSelectAll && isEveryItemSelected(items, refreshedSelection)
      )
      setSelectedItems(refreshedSelection)
    },
    [setSelectedItems]
  )

  const newItemHighlightContext = useOptionalNewItemHighlightContext()

  const isItemSelected = id => {
    return selectedItems[id] !== undefined
  }

  const toggleSelectedItem = item => {
    if (newItemHighlightContext?.highlightedItems?.length) {
      newItemHighlightContext.clearItems()
    }

    if (isItemSelected(item._id)) {
      const { [item._id]: _, ...stillSelected } = selectedItems
      setSelectedItems(stillSelected)
    } else {
      setSelectedItems({ ...selectedItems, [item._id]: item })
    }
  }

  const selectAll = items => {
    const selectableItems = omitUnreadableRecents(
      Object.fromEntries(items.map(item => [item._id, item]))
    )
    setSelectedItems(selectableItems)
    setIsSelectAll(Object.keys(selectableItems).length > 0)
  }

  const clearSelection = useCallback(() => {
    setIsSelectAll(false)
    setSelectedItems({})
  }, [setSelectedItems])

  const toggleSelectAllItems = items => {
    if (isSelectAll) {
      clearSelection()
    } else {
      selectAll(items)
    }
  }

  const showSelectionBar = () => setSelectionBarOpen(true)
  const hideSelectionBar = useCallback(() => {
    clearSelection()
    setSelectionBarOpen(false)
  }, [clearSelection])

  const isSelectionBarVisible = useMemo(() => {
    return Object.keys(selectedItems).length !== 0 || isSelectionBarOpen
  }, [isSelectionBarOpen, selectedItems])

  const deselectItems = useCallback(
    items => {
      const deselectedIds = new Set(items.map(item => item._id))
      const selectedEntries = Object.entries(selectedItemsRef.current)
      const remainingEntries = selectedEntries.filter(
        ([id]) => !deselectedIds.has(id)
      )
      if (remainingEntries.length === selectedEntries.length) return

      // An open bar outlives its selection and would read "0 items"
      if (remainingEntries.length === 0) hideSelectionBar()
      else setSelectedItems(Object.fromEntries(remainingEntries))
    },
    [hideSelectionBar, setSelectedItems]
  )

  return (
    <SelectionContext.Provider
      value={{
        showSelectionBar,
        hideSelectionBar,
        clearSelection,
        isSelectionBarVisible,
        selectedItems: Object.values(selectedItems),
        toggleSelectedItem,
        deselectItems,
        selectAll,
        isItemSelected,
        isSelectAll,
        toggleSelectAllItems,
        setSelectedItems,
        setIsSelectAll,
        refreshSelectedItems
      }}
    >
      {clearOnLocationChange && (
        <SelectionRouteCleaner onLocationChange={hideSelectionBar} />
      )}
      {children}
    </SelectionContext.Provider>
  )
}

const useSelectionContext = () => useContext(SelectionContext)

export { SelectionProvider, useSelectionContext }
