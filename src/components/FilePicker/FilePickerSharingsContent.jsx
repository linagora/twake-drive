import PropTypes from 'prop-types'
import { useMemo } from 'react'

import { isSharingShortcutNew } from 'cozy-client/dist/models/file'
import { useSharingContext } from 'cozy-sharing'

import { isItemTypeDisplayed } from './helpers'

import { DEFAULT_SORT } from '@/config/sort'
import { SHARING_TAB_WITH_ME } from '@/constants/config'
import { sortFiles } from '@/modules/views/Folder/sortFiles'
import { useFilteredSharings } from '@/modules/views/Sharings/useFilteredSharings'
import {
  getSharingsFetchStatus,
  useSharingsQueryResult
} from '@/modules/views/Sharings/useSharingsQueryResult'

export const FilePickerSharingsContent = ({
  renderFilePickerContent,
  rootBreadcrumbPath,
  sharedDocumentIds,
  displayedTypes,
  isItemIncluded,
  isItemDisabled: externalIsItemDisabled,
  getItemDisabledReason,
  sortOrder,
  sharingsTabs
}) => {
  const { allLoaded } = useSharingContext()
  const isItemDisabled = item =>
    isSharingShortcutNew(item) || externalIsItemDisabled(item)
  const sharingsResult = useSharingsQueryResult(sharedDocumentIds, allLoaded)
  const { filteredResult, sharedDrivesLoaded, sharedDrivesError } =
    useFilteredSharings({
      result: sharingsResult,
      sharedDocumentIds,
      tab: sharingsTabs
    })

  const fetchStatus = getSharingsFetchStatus({
    allLoaded,
    filteredResult,
    sharedDrivesLoaded,
    sharedDrivesError
  })

  const items = useMemo(
    () =>
      fetchStatus === 'loaded'
        ? sortFiles(
            (filteredResult.data ?? [])
              .filter(
                item =>
                  isItemTypeDisplayed(item, displayedTypes) &&
                  isItemIncluded(item)
              )
              .map(item => (item.type ? item : { ...item, type: 'file' })),
            sortOrder
          )
        : [],
    [
      displayedTypes,
      fetchStatus,
      filteredResult.data,
      isItemIncluded,
      sortOrder
    ]
  )

  return renderFilePickerContent({
    items,
    fetchStatus,
    hasMore: false,
    fetchMore: null,
    breadcrumbPath: [rootBreadcrumbPath],
    isItemDisabled,
    getItemDisabledReason,
    emptyMessageKey: 'empty.sharing_text'
  })
}

FilePickerSharingsContent.propTypes = {
  renderFilePickerContent: PropTypes.func.isRequired,
  rootBreadcrumbPath: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired
  }).isRequired,
  sharedDocumentIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  displayedTypes: PropTypes.arrayOf(PropTypes.string).isRequired,
  isItemIncluded: PropTypes.func.isRequired,
  isItemDisabled: PropTypes.func,
  getItemDisabledReason: PropTypes.func,
  sortOrder: PropTypes.shape({
    attribute: PropTypes.string.isRequired,
    order: PropTypes.string.isRequired
  }).isRequired,
  /** Tabs of the Sharings view listed here */
  sharingsTabs: PropTypes.arrayOf(PropTypes.string)
}

FilePickerSharingsContent.defaultProps = {
  isItemIncluded: () => true,
  isItemDisabled: () => false,
  getItemDisabledReason: () => null,
  sortOrder: DEFAULT_SORT,
  sharingsTabs: [SHARING_TAB_WITH_ME]
}
