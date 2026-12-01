import cx from 'classnames'
import PropTypes from 'prop-types'
import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef
} from 'react'

import Box from 'cozy-ui/transpiled/react/Box'
import VirtualizedTable from 'cozy-ui/transpiled/react/Table/Virtualized'
import virtuosoComponents from 'cozy-ui/transpiled/react/Table/Virtualized/virtuosoComponents'
import TableBody from 'cozy-ui/transpiled/react/TableBody'
import TableCell from 'cozy-ui/transpiled/react/TableCell'
import TableRow from 'cozy-ui/transpiled/react/TableRow'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { PickerViewTableCell } from './PickerViewTableCell'
import { usePickerItemHandlers } from './usePickerItemHandlers'

export const makePickerViewColumns = t => [
  {
    id: 'name',
    label: t('table.head_name'),
    maxWidth: 0,
    sortable: false
  },
  {
    id: 'updated_at',
    label: t('table.head_update'),
    width: 160,
    sortable: false
  },
  {
    id: 'size',
    label: t('table.head_size'),
    width: 100,
    sortable: false
  }
]

export const PickerViewTableRow = forwardRef(
  ({ item, context, className, ...props }, ref) => {
    const row = item
    const isDisabled = context.isItemDisabled(row)
    const disabledReason = context.getItemDisabledReason?.(row)
    const { t } = useI18n()

    const handlers = usePickerItemHandlers({
      ...context,
      item: row,
      isDisabled
    })

    return (
      <TableRow
        {...props}
        ref={ref}
        data-testid="list-item"
        data-file-id={row?._id}
        aria-disabled={isDisabled}
        aria-label={
          disabledReason ? `${row.name}. ${t(disabledReason)}` : undefined
        }
        className={cx(
          className,
          'virtualized',
          !isDisabled && 'u-c-pointer',
          isDisabled && 'u-c-default u-o-50'
        )}
        selected={context.isSelectedItem(row)}
        {...handlers}
        hover={!isDisabled}
      />
    )
  }
)

PickerViewTableRow.displayName = 'PickerViewTableRow'
PickerViewTableRow.propTypes = {
  item: PropTypes.object,
  context: PropTypes.shape({
    data: PropTypes.array,
    isSelectedItem: PropTypes.func.isRequired,
    isItemDisabled: PropTypes.func.isRequired,
    getItemDisabledReason: PropTypes.func,
    isMobile: PropTypes.bool.isRequired,
    selectionModeActive: PropTypes.bool.isRequired,
    onItemClick: PropTypes.func.isRequired,
    onItemToggle: PropTypes.func,
    onItemDoubleClick: PropTypes.func
  }).isRequired,
  className: PropTypes.string
}

export const PickerViewTableRowMemo = memo(PickerViewTableRow)

export const MobileTableHead = forwardRef(
  function MobileTableHead(_props, ref) {
    return <thead ref={ref} />
  }
)

export const PickerViewTableBody = forwardRef(
  ({ context, children, ...props }, ref) => (
    <TableBody {...props} ref={ref}>
      {context.beforeItems && (
        <TableRow data-testid="picker-view-before-items">
          <TableCell colSpan={context.columns.length}>
            {context.beforeItems}
          </TableCell>
        </TableRow>
      )}
      {children}
    </TableBody>
  )
)

PickerViewTableBody.displayName = 'PickerViewTableBody'

const tableComponents = {
  ...virtuosoComponents,
  TableBody: PickerViewTableBody,
  TableRow: PickerViewTableRowMemo
}

const mobileTableComponents = {
  ...tableComponents,
  TableHead: MobileTableHead
}

export const PickerViewTable = memo(
  ({
    items = [],
    itemsIdsSelected = [],
    onItemClick = () => {},
    onItemToggle = () => {},
    onItemDoubleClick,
    onItemNavigate,
    isItemDisabled = () => false,
    getItemDisabledReason = () => null,
    fetchMore,
    nextPageKey = null,
    scrollerRef,
    virtuosoRef,
    withFilePath,
    beforeItems
  }) => {
    const { t } = useI18n()
    const { isMobile } = useBreakpoints()
    const columns = useMemo(() => {
      const defaultColumns = makePickerViewColumns(t)
      return isMobile ? defaultColumns.slice(0, 1) : defaultColumns
    }, [isMobile, t])

    // An empty folder page can unlock file pagination without moving the visible end.
    const pendingEnd = useRef(null)
    const handleRangeChanged = ({ endIndex }) => {
      if (endIndex !== items.length - 1) pendingEnd.current = null
      else if (!fetchMore) pendingEnd.current = { index: endIndex }
    }
    const handleEndReached = index => {
      pendingEnd.current = { index, requested: nextPageKey }
      fetchMore(index)
    }
    useEffect(() => {
      const end = pendingEnd.current
      if (!end || end.index !== items.length - 1) return
      if (fetchMore && end.requested !== nextPageKey) {
        end.requested = nextPageKey
        fetchMore(end.index)
      }
    }, [fetchMore, items.length, nextPageKey])

    const selectionModeActive = itemsIdsSelected.length > 0
    const isSelectedItem = useCallback(
      item => Boolean(item && itemsIdsSelected.includes(item._id)),
      [itemsIdsSelected]
    )
    const selectedItems = useMemo(
      () => items.filter(isSelectedItem),
      [items, isSelectedItem]
    )
    const tableComponentsProps = useMemo(
      () => ({
        rowContent: {
          children: (
            <PickerViewTableCell
              selectionModeActive={selectionModeActive}
              isSelectedItem={isSelectedItem}
              onItemNavigate={onItemNavigate}
              isItemDisabled={isItemDisabled}
              getItemDisabledReason={getItemDisabledReason}
              withFilePath={withFilePath}
            />
          )
        }
      }),
      [
        getItemDisabledReason,
        isItemDisabled,
        isSelectedItem,
        onItemNavigate,
        selectionModeActive,
        withFilePath
      ]
    )

    const tableContext = useMemo(
      () => ({
        data: items,
        isMobile,
        selectionModeActive,
        isItemDisabled,
        getItemDisabledReason,
        isSelectedItem,
        onItemClick,
        onItemToggle,
        onItemDoubleClick,
        onItemNavigate,
        beforeItems,
        columns
      }),
      [
        isItemDisabled,
        getItemDisabledReason,
        isMobile,
        isSelectedItem,
        items,
        onItemClick,
        onItemDoubleClick,
        onItemNavigate,
        onItemToggle,
        selectionModeActive,
        beforeItems,
        columns
      ]
    )

    return (
      <Box
        className="u-ph-1"
        height="100%"
        flex={1}
        minHeight={0}
        px={3}
        boxSizing="border-box"
      >
        <VirtualizedTable
          ref={virtuosoRef}
          context={tableContext}
          components={isMobile ? mobileTableComponents : tableComponents}
          rows={items}
          columns={columns}
          rangeChanged={handleRangeChanged}
          endReached={fetchMore ? handleEndReached : null}
          scrollerRef={scrollerRef}
          selectedItems={selectedItems}
          isSelectedItem={isSelectedItem}
          componentsProps={tableComponentsProps}
        />
      </Box>
    )
  }
)

PickerViewTable.displayName = 'PickerViewTable'
PickerViewTable.propTypes = {
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  itemsIdsSelected: PropTypes.arrayOf(PropTypes.string),
  onItemClick: PropTypes.func,
  onItemToggle: PropTypes.func,
  onItemDoubleClick: PropTypes.func,
  onItemNavigate: PropTypes.func,
  isItemDisabled: PropTypes.func.isRequired,
  getItemDisabledReason: PropTypes.func,
  fetchMore: PropTypes.func,
  nextPageKey: PropTypes.string,
  scrollerRef: PropTypes.func,
  virtuosoRef: PropTypes.object,
  withFilePath: PropTypes.bool,
  beforeItems: PropTypes.node
}

export default PickerViewTable
