import React from 'react'
import { useSearchParams } from 'react-router-dom'

import { useQuery } from 'cozy-client'
import {
  addToCozySharingLink,
  createCozySharingLink,
  syncToCozySharingLink,
  OpenSharingLinkButton
} from 'cozy-sharing'
import { makeActions } from 'cozy-ui/transpiled/react/ActionsMenu/Actions'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import OpenInNewTabButton from '@/components/EditorToolbar/OpenInNewTabButton'
import Sharing from '@/components/EditorToolbar/Sharing'
import { useRedirectLink } from '@/hooks/useRedirectLink'
import PublicToolbarMoreMenu from '@/modules/public/PublicToolbarMoreMenu'
import { useOnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'
import { ScribeButton } from '@/modules/views/OnlyOffice/Scribe/ScribeButton'
import FileIcon from '@/modules/views/OnlyOffice/Toolbar/FileIcon'
import SummarizeByAIButtonWrapper from '@/modules/views/OnlyOffice/Toolbar/SummarizeByAIButtonWrapper'
import { showCreateCozyButton } from '@/modules/views/OnlyOffice/helpers'
import EditorTitleStart from '@/modules/views/editor/EditorTitleStart'
import { buildFileOrFolderByIdQuery, buildFileWhereByIdQuery } from '@/queries'

const Toolbar = ({ sharingInfos }) => {
  const { isMobile } = useBreakpoints()
  const [searchParams] = useSearchParams(window.location.search)
  const {
    isEditorReady,
    isReadOnly,
    fileId,
    isPublic,
    isInIntent,
    onIntentEnd
  } = useOnlyOfficeContext()
  const { t } = useI18n()
  const { redirectBack, canRedirect } = useRedirectLink({ isPublic })

  const fileQuery = isPublic
    ? buildFileOrFolderByIdQuery(fileId) // do not return path but return correctly data in public context
    : buildFileWhereByIdQuery(fileId) // return path but get a 403 in public context

  const { data } = useQuery(fileQuery.definition, fileQuery.options)
  const file = Array.isArray(data) ? data[0] : data

  if (!file) return null

  const {
    addSharingLink,
    syncSharingLink,
    createCozyLink,
    isSharingShortcutCreated,
    loading
  } = sharingInfos

  const showBackButton = canRedirect

  const handleOnClick = () => {
    redirectBack()
  }

  // Check if the share shortcut has not yet been added
  const isShareNotAdded = !loading && !isSharingShortcutCreated
  // Check if you are sharing Cozy to Cozy (Link sharing is on the `/public` route)
  const isCozyToCozySharing = window.location.pathname === '/preview'
  // Check if you are sharing Cozy to Cozy synced (Also on the `/public` route)
  const isCozyToCozySharingSynced = searchParams.has('username')

  // addSharingLink exists only in cozy to cozy sharing
  const link = isCozyToCozySharing ? addSharingLink : createCozyLink
  const showSharingLinkButton = showCreateCozyButton({
    isPublic,
    isMobile,
    isShareNotAdded,
    isCozyToCozySharingSynced
  })
  const actions = makeActions(
    [
      !isCozyToCozySharing && !showSharingLinkButton && createCozySharingLink,
      isCozyToCozySharing && addToCozySharingLink,
      isCozyToCozySharing && syncToCozySharingLink
    ],
    {
      t,
      addSharingLink,
      syncSharingLink,
      createCozyLink,
      isSharingShortcutCreated
    }
  )

  return (
    <>
      <EditorTitleStart
        file={file}
        icon={file.class && <FileIcon fileClass={file.class} />}
        isPublic={isPublic}
        isReadOnly={isReadOnly}
        canRedirect={showBackButton}
        isInIntent={isInIntent}
        onBack={handleOnClick}
      />
      {showSharingLinkButton && (
        <OpenSharingLinkButton
          link={link}
          isSharingShortcutCreated={isSharingShortcutCreated}
          variant="primary"
        />
      )}

      {isPublic && !isCozyToCozySharingSynced && (
        <PublicToolbarMoreMenu files={[file]} actions={actions} />
      )}

      <ScribeButton />

      {!isInIntent && <SummarizeByAIButtonWrapper isLoaded={isEditorReady} />}

      {isInIntent && <OpenInNewTabButton fileId={fileId} />}

      {!isPublic && isEditorReady && (
        <Sharing file={file} onLeave={isInIntent ? onIntentEnd : undefined} />
      )}
    </>
  )
}

export default React.memo(Toolbar)
