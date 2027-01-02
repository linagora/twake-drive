import React, { FC } from 'react'
import { Outlet, useParams } from 'react-router-dom'

import { hasQueryBeenLoaded } from 'cozy-client'
import type { UseQueryReturnValue } from 'cozy-client/types/types'
import { Content } from 'cozy-ui/transpiled/react/Layout'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { NextcloudBanner } from '@/modules/nextcloud/components/NextcloudBanner'
import { NextcloudBreadcrumb } from '@/modules/nextcloud/components/NextcloudBreadcrumb'
import { NextcloudTrashFolderBody } from '@/modules/nextcloud/components/NextcloudTrashFolderBody'
import { useNextcloudFolder } from '@/modules/nextcloud/hooks/useNextcloudFolder'
import { useNextcloudPath } from '@/modules/nextcloud/hooks/useNextcloudPath'
import { TrashToolbar } from '@/modules/trash/components/TrashToolbar'
import FolderView from '@/modules/views/Folder/FolderView'
import FolderViewHeader from '@/modules/views/Folder/FolderViewHeader'

const NextcloudTrashView: FC = () => {
  const { isMobile } = useBreakpoints()
  const { sourceAccount } = useParams()
  const path = useNextcloudPath({
    insideTrash: true
  })

  const { nextcloudResult } = useNextcloudFolder({
    sourceAccount,
    path,
    insideTrash: true
  })

  // Only the trash root: emptying from one of its folders empties the whole trash
  const isTrashEmpty =
    path === '/trash/' &&
    !!hasQueryBeenLoaded(nextcloudResult) &&
    nextcloudResult.data?.length === 0

  return (
    <FolderView isNotFound={false}>
      <Content className={isMobile ? '' : 'u-pt-1'}>
        <FolderViewHeader>
          <NextcloudBreadcrumb sourceAccount={sourceAccount} path={path} />
          <TrashToolbar isTrashEmpty={isTrashEmpty} />
        </FolderViewHeader>
        <NextcloudBanner />
        <NextcloudTrashFolderBody
          path={path}
          queryResults={[nextcloudResult as UseQueryReturnValue]}
        />
        <Outlet />
      </Content>
    </FolderView>
  )
}

export { NextcloudTrashView }
