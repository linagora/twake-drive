import cx from 'classnames'
import PropTypes from 'prop-types'
import React, { useEffect } from 'react'

import Alert from 'cozy-ui/transpiled/react/Alert'
import Box from 'cozy-ui/transpiled/react/Box'
import Buttons from 'cozy-ui/transpiled/react/Buttons'
import LinearProgress from 'cozy-ui/transpiled/react/LinearProgress'
import ListItemSkeleton from 'cozy-ui/transpiled/react/Skeletons/ListItemSkeleton'
import { useI18n } from 'twake-i18n'

import { EmptyMessage as DefaultEmptyMessage } from './EmptyMessage'
import PickerViewBreadcrumb from './PickerViewBreadcrumb'
import { PickerViewGrid } from './PickerViewGrid'
import { PickerViewTable } from './PickerViewTable'
import styles from './styles.styl'

import {
  filePickerViewTypes,
  DEFAULT_FILE_PICKER_VIEW_TYPE
} from '@/components/FilePicker/constants'

function PickerViewErrorMessage({ error }) {
  const { t } = useI18n()

  if (!error) return null

  return (
    <Alert
      severity="error"
      data-testid="file-picker-error"
      className="u-mt-1 u-mh-1"
    >
      {t(`FilePicker.errors.${error}`, { _: error })}
    </Alert>
  )
}

PickerViewErrorMessage.propTypes = {
  error: PropTypes.string
}

function PickerViewItemsContent({
  items,
  viewType,
  hasMore,
  fetchMore,
  nextPageKey,
  isFetchingMore,
  selectedItemIds,
  isItemDisabled,
  getItemDisabledReason,
  onItemClick,
  onItemToggle,
  onItemDoubleClick,
  onItemNavigate,
  withFilePath,
  virtuosoRef,
  scrollerRef,
  beforeItems
}) {
  const ItemsView =
    viewType === filePickerViewTypes.GRID ? PickerViewGrid : PickerViewTable

  return (
    <>
      {isFetchingMore && (
        <LinearProgress
          className="u-mh-1"
          data-testid="file-picker-loading-more"
        />
      )}
      <ItemsView
        items={items}
        itemsIdsSelected={selectedItemIds}
        isItemDisabled={isItemDisabled}
        getItemDisabledReason={getItemDisabledReason}
        onItemClick={onItemClick}
        onItemToggle={onItemToggle}
        onItemDoubleClick={onItemDoubleClick}
        onItemNavigate={onItemNavigate}
        fetchMore={hasMore ? fetchMore : null}
        nextPageKey={nextPageKey}
        scrollerRef={scrollerRef}
        virtuosoRef={virtuosoRef}
        withFilePath={withFilePath}
        beforeItems={beforeItems}
      />
    </>
  )
}

PickerViewItemsContent.propTypes = {
  viewType: PropTypes.oneOf(Object.values(filePickerViewTypes)),
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  hasMore: PropTypes.bool.isRequired,
  fetchMore: PropTypes.func,
  nextPageKey: PropTypes.string,
  isFetchingMore: PropTypes.bool.isRequired,
  selectedItemIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  isItemDisabled: PropTypes.func.isRequired,
  getItemDisabledReason: PropTypes.func,
  onItemClick: PropTypes.func,
  onItemToggle: PropTypes.func,
  onItemDoubleClick: PropTypes.func,
  onItemNavigate: PropTypes.func,
  withFilePath: PropTypes.bool.isRequired,
  virtuosoRef: PropTypes.object,
  scrollerRef: PropTypes.oneOfType([PropTypes.func, PropTypes.object]),
  beforeItems: PropTypes.node
}

function PickerViewContent({
  items,
  viewType,
  fetchStatus,
  hasMore,
  fetchMore,
  nextPageKey,
  isFetchingMore,
  keepItemsOnError,
  onRetry,
  errorMessageKey,
  withFilePath,
  selectedItemIds,
  isItemDisabled,
  getItemDisabledReason,
  onItemClick,
  onItemToggle,
  onItemDoubleClick,
  onItemNavigate,
  error,
  emptyMessage,
  beforeItems,
  isSectionChanging,
  virtuosoRef,
  scrollerRef
}) {
  const { t } = useI18n()
  const hasItems = items.length > 0
  const hasSourceError = ['error', 'failed'].includes(fetchStatus)
  const hasRetry = onRetry !== null
  const showErrorInsteadOfRows =
    hasSourceError && (!hasItems || (!keepItemsOnError && !hasRetry))
  const isSourceErrorShown =
    !isSectionChanging && hasSourceError && (showErrorInsteadOfRows || hasRetry)

  return (
    <>
      <PickerViewErrorMessage error={error} />
      {isSectionChanging ? null : showErrorInsteadOfRows ? (
        beforeItems
      ) : fetchStatus === 'loading' && !isFetchingMore ? (
        <Box
          px={3}
          role="status"
          aria-label={t('loading.message')}
          data-testid="file-picker-loading"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <ListItemSkeleton key={index} hasSecondary divider={index !== 2} />
          ))}
        </Box>
      ) : !hasItems ? (
        <>
          {beforeItems}
          {emptyMessage ?? <DefaultEmptyMessage />}
        </>
      ) : (
        <PickerViewItemsContent
          viewType={viewType}
          items={items}
          hasMore={hasMore && !hasRetry}
          fetchMore={fetchMore}
          nextPageKey={nextPageKey}
          isFetchingMore={isFetchingMore}
          selectedItemIds={selectedItemIds}
          isItemDisabled={isItemDisabled}
          getItemDisabledReason={getItemDisabledReason}
          onItemClick={onItemClick}
          onItemToggle={onItemToggle}
          onItemDoubleClick={onItemDoubleClick}
          onItemNavigate={onItemNavigate}
          withFilePath={withFilePath}
          beforeItems={beforeItems}
          virtuosoRef={virtuosoRef}
          scrollerRef={scrollerRef}
        />
      )}
      {isSourceErrorShown && (
        <Alert
          severity="error"
          data-testid="file-picker-source-error"
          className="u-mt-1 u-mh-1"
          action={
            hasRetry ? (
              <Buttons
                variant="text"
                label={t('FilePicker.retry')}
                onClick={onRetry}
              />
            ) : null
          }
        >
          {t(errorMessageKey)}
        </Alert>
      )}
    </>
  )
}

PickerViewContent.propTypes = {
  viewType: PropTypes.oneOf(Object.values(filePickerViewTypes)),
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  fetchStatus: PropTypes.string.isRequired,
  hasMore: PropTypes.bool.isRequired,
  fetchMore: PropTypes.func,
  nextPageKey: PropTypes.string,
  isFetchingMore: PropTypes.bool.isRequired,
  keepItemsOnError: PropTypes.bool.isRequired,
  onRetry: PropTypes.func,
  errorMessageKey: PropTypes.string.isRequired,
  withFilePath: PropTypes.bool.isRequired,
  selectedItemIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  isItemDisabled: PropTypes.func.isRequired,
  getItemDisabledReason: PropTypes.func,
  onItemClick: PropTypes.func,
  onItemToggle: PropTypes.func,
  onItemDoubleClick: PropTypes.func,
  onItemNavigate: PropTypes.func,
  error: PropTypes.string,
  emptyMessage: PropTypes.node,
  beforeItems: PropTypes.node,
  isSectionChanging: PropTypes.bool.isRequired,
  virtuosoRef: PropTypes.object,
  scrollerRef: PropTypes.oneOfType([PropTypes.func, PropTypes.object])
}

export const PickerView = ({
  items = [],
  viewType = DEFAULT_FILE_PICKER_VIEW_TYPE,
  breadcrumbPath,
  onBreadcrumbClick,
  fetchStatus = 'loaded',
  hasMore = false,
  fetchMore = null,
  nextPageKey = null,
  isFetchingMore = false,
  keepItemsOnError = false,
  onRetry = null,
  errorMessageKey = 'error.open_folder',
  withFilePath = false,
  selectedItemIds = [],
  isItemDisabled = () => false,
  getItemDisabledReason = () => null,
  onItemClick,
  onItemToggle,
  onItemDoubleClick,
  onItemNavigate,
  error,
  emptyMessage,
  beforeItems = null,
  isNavigationDisabled = false,
  isSectionChanging = false,
  onSectionReady,
  selectionContainerRef,
  virtuosoRef,
  scrollerRef
}) => {
  useEffect(() => {
    if (isSectionChanging && (fetchStatus !== 'loading' || isFetchingMore)) {
      onSectionReady?.()
    }
  }, [fetchStatus, isFetchingMore, isSectionChanging, onSectionReady])

  return (
    <Box
      ref={selectionContainerRef}
      tabIndex={-1}
      className={cx(
        'u-pos-absolute u-top-0 u-right-0 u-bottom-0 u-left-0',
        styles.pickerViewSelectionContainer
      )}
      display="flex"
      flexDirection="column"
    >
      <Box pl={2.5} pr={2} py={0} className="u-mt-half">
        <PickerViewBreadcrumb
          path={breadcrumbPath}
          onBreadcrumbClick={onBreadcrumbClick}
          isNavigationDisabled={isNavigationDisabled}
        />
      </Box>
      <PickerViewContent
        viewType={viewType}
        items={items}
        fetchStatus={fetchStatus}
        hasMore={hasMore}
        fetchMore={fetchMore}
        nextPageKey={nextPageKey}
        isFetchingMore={isFetchingMore}
        keepItemsOnError={keepItemsOnError}
        onRetry={onRetry}
        errorMessageKey={errorMessageKey}
        withFilePath={withFilePath}
        selectedItemIds={selectedItemIds}
        isItemDisabled={isItemDisabled}
        getItemDisabledReason={getItemDisabledReason}
        onItemClick={onItemClick}
        onItemToggle={onItemToggle}
        onItemDoubleClick={onItemDoubleClick}
        onItemNavigate={onItemNavigate}
        error={error}
        emptyMessage={emptyMessage}
        beforeItems={beforeItems}
        isSectionChanging={isSectionChanging}
        virtuosoRef={virtuosoRef}
        scrollerRef={scrollerRef}
      />
    </Box>
  )
}

PickerView.displayName = 'PickerView'
PickerView.propTypes = {
  viewType: PropTypes.oneOf(Object.values(filePickerViewTypes)),
  items: PropTypes.arrayOf(PropTypes.object),
  breadcrumbPath: PropTypes.array,
  onBreadcrumbClick: PropTypes.func,
  fetchStatus: PropTypes.string,
  hasMore: PropTypes.bool,
  fetchMore: PropTypes.func,
  nextPageKey: PropTypes.string,
  isFetchingMore: PropTypes.bool,
  keepItemsOnError: PropTypes.bool,
  onRetry: PropTypes.func,
  errorMessageKey: PropTypes.string,
  withFilePath: PropTypes.bool,
  selectedItemIds: PropTypes.arrayOf(PropTypes.string),
  isItemDisabled: PropTypes.func,
  getItemDisabledReason: PropTypes.func,
  onItemClick: PropTypes.func,
  onItemToggle: PropTypes.func,
  onItemDoubleClick: PropTypes.func,
  onItemNavigate: PropTypes.func,
  error: PropTypes.string,
  emptyMessage: PropTypes.node,
  beforeItems: PropTypes.node,
  isNavigationDisabled: PropTypes.bool,
  isSectionChanging: PropTypes.bool,
  onSectionReady: PropTypes.func,
  selectionContainerRef: PropTypes.object,
  virtuosoRef: PropTypes.object,
  scrollerRef: PropTypes.oneOfType([PropTypes.func, PropTypes.object])
}

export default PickerView
