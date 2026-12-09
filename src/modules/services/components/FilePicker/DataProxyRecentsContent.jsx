import React from 'react'

import { RecentsContent } from './RecentsContent'

import useRecentFiles from '@/hooks/useRecentFiles'
import { WithDataProxy } from '@/lib/WithDataProxy'

// The recents of DataProxy, loaded apart (React.lazy): cozy-dataproxy-lib is
// only fetched when the recents tab opens without the personal recents.
const DataProxyRecents = props => {
  const { data, fetchStatus } = useRecentFiles()

  return (
    <RecentsContent
      {...props}
      items={data ?? []}
      fetchStatus={fetchStatus}
      hasMore={false}
      fetchMore={null}
    />
  )
}

const DataProxyRecentsContent = props => (
  <WithDataProxy>
    <DataProxyRecents {...props} />
  </WithDataProxy>
)

export default DataProxyRecentsContent
