import React, { useMemo } from 'react'
import { RemoveScroll } from 'react-remove-scroll'

import { isQueryLoading, useQuery } from 'cozy-client'
import Viewer, {
  FooterActionButtons,
  ForwardOrDownloadButton,
  ToolbarButtons,
  SharingButton
} from 'cozy-viewer'
import { useI18n } from 'twake-i18n'

import OpenInNewTabButton from '@/components/EditorToolbar/OpenInNewTabButton'
import Oops from '@/components/Error/Oops'
import Loader from '@/components/Loader'
import { useRedirectLink } from '@/hooks/useRedirectLink'
import '@/lib/pdfjsWorker'
import IntentError from '@/modules/services/components/IntentError'
import { useOnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'
import { buildFileOrFolderByIdQuery } from '@/queries'

const FallbackViewer = () => {
  const { t } = useI18n()
  const { fileId, isPublic, isInIntent, onIntentEnd } = useOnlyOfficeContext()
  const { redirectBack } = useRedirectLink({ isPublic })

  const fileQuery = useMemo(() => buildFileOrFolderByIdQuery(fileId), [fileId])
  const fileResult = useQuery(fileQuery.definition, fileQuery.options)
  const files = useMemo(() => [fileResult.data], [fileResult])

  if (isQueryLoading(fileResult)) {
    return <Loader />
  }

  if (fileResult.fetchStatus === 'failed') {
    return isInIntent ? (
      <IntentError title={t('error.open_file')} />
    ) : (
      <Oops title={t('error.open_file')} />
    )
  }

  return (
    <RemoveScroll>
      <Viewer
        files={files}
        currentIndex={0}
        onCloseRequest={isInIntent ? onIntentEnd : redirectBack}
      >
        <ToolbarButtons>
          {isInIntent && (
            <OpenInNewTabButton
              fileId={fileId}
              className="u-primaryContrastTextColor"
            />
          )}
          <SharingButton variant="iconButton" />
        </ToolbarButtons>
        <FooterActionButtons>
          <SharingButton />
          <ForwardOrDownloadButton variant="buttonIcon" />
        </FooterActionButtons>
      </Viewer>
    </RemoveScroll>
  )
}

export default React.memo(FallbackViewer)
