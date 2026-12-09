import PropTypes from 'prop-types'
import React, { lazy, Suspense, useCallback } from 'react'

import { isSharingShortcut } from 'cozy-client/dist/models/file'
import useFlag from 'cozy-flags/dist/useFlag'

import { RecentsContent } from './RecentsContent'

import { isItemTypeDisplayed } from '@/components/FilePicker/helpers'
import { usePersonalRecents } from '@/hooks/usePersonalRecents'
import {
  isTrashedDocument,
  isUnreadableRecent
} from '@/modules/filelist/helpers'

const DataProxyRecentsContent = lazy(() => import('./DataProxyRecentsContent'))

const PersonalRecentsContent = ({
  displayedTypes,
  isItemIncluded,
  ...props
}) => {
  const isVisible = useCallback(
    item =>
      !isUnreadableRecent(item) &&
      !isTrashedDocument(item) &&
      !isSharingShortcut(item) &&
      isItemTypeDisplayed(item, displayedTypes) &&
      isItemIncluded(item),
    [displayedTypes, isItemIncluded]
  )
  const { data, fetchStatus, hasMore, fetchMore } = usePersonalRecents({
    isVisible
  })

  return (
    <RecentsContent
      {...props}
      items={data}
      fetchStatus={fetchStatus}
      hasMore={hasMore}
      fetchMore={fetchMore}
    />
  )
}

export const FilePickerRecentsContent = ({
  displayedTypes,
  isItemIncluded,
  ...props
}) => {
  // The intents load the flags after the first render: follow their changes.
  const hasPersonalRecents = useFlag('drive.recents.enabled')

  return hasPersonalRecents ? (
    <PersonalRecentsContent
      {...props}
      displayedTypes={displayedTypes}
      isItemIncluded={isItemIncluded}
    />
  ) : (
    <Suspense
      fallback={
        <RecentsContent
          {...props}
          items={[]}
          fetchStatus="loading"
          hasMore={false}
          fetchMore={null}
        />
      }
    >
      <DataProxyRecentsContent {...props} />
    </Suspense>
  )
}

FilePickerRecentsContent.propTypes = {
  renderContent: PropTypes.func.isRequired,
  rootBreadcrumbPath: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired
  }).isRequired,
  displayedTypes: PropTypes.arrayOf(PropTypes.string),
  isItemIncluded: PropTypes.func,
  isItemDisabled: PropTypes.func,
  getItemDisabledReason: PropTypes.func
}

FilePickerRecentsContent.defaultProps = {
  displayedTypes: [],
  isItemIncluded: () => true,
  isItemDisabled: () => false,
  getItemDisabledReason: () => null
}
