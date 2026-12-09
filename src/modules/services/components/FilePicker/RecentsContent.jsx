import { useEffect } from 'react'

import { useSelectionContext } from '@/modules/selection/SelectionProvider'

export const RecentsContent = ({
  items,
  fetchStatus,
  hasMore,
  fetchMore,
  renderContent,
  rootBreadcrumbPath,
  isItemDisabled,
  getItemDisabledReason
}) => {
  const { selectedItems, setIsSelectAll, setSelectedItems } =
    useSelectionContext()

  useEffect(() => {
    if (fetchStatus === 'loading') return

    const itemIds = new Set(items.map(item => item._id))
    const remainingSelectedItems = selectedItems.filter(item =>
      itemIds.has(item._id)
    )

    if (remainingSelectedItems.length === selectedItems.length) return

    setSelectedItems(
      Object.fromEntries(remainingSelectedItems.map(item => [item._id, item]))
    )
    setIsSelectAll(false)
  }, [items, fetchStatus, selectedItems, setIsSelectAll, setSelectedItems])

  return renderContent({
    items,
    fetchStatus,
    hasMore,
    fetchMore,
    breadcrumbPath: [rootBreadcrumbPath],
    isItemDisabled,
    getItemDisabledReason,
    withFilePath: true,
    isFetchingMore: fetchStatus === 'loading' && items.length > 0,
    keepItemsOnError: true,
    emptyMessageKey: 'FilePicker.recents.empty',
    errorMessageKey: 'FilePicker.recents.error'
  })
}
