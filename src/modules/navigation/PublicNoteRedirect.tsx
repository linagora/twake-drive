import React, { FC, useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'

import { Icon, SadCozy } from '@linagora/twake-icons'
import { useClient } from 'cozy-client'
import { fetchURL } from 'cozy-client/dist/models/note'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import Empty from 'cozy-ui/transpiled/react/Empty'
import { useI18n } from 'twake-i18n'

import { replaceLocation } from '@/hooks/helpers'
import { joinPath } from '@/lib/path'
import { DummyLayout } from '@/modules/layout/DummyLayout'

const PublicNoteRedirect: FC = () => {
  const { t } = useI18n()
  const { fileId, driveId } = useParams()
  const { search } = useLocation()
  const client = useClient()

  const [fetchStatus, setFetchStatus] = useState<
    'failed' | 'loading' | 'pending' | 'loaded'
  >('pending')

  useEffect(() => {
    // A response for a note the user already left must not replace the page
    let isCurrent = true
    const fetchNoteUrl = async (fileId: string): Promise<void> => {
      setFetchStatus('loading')

      try {
        // Inside notes, we need to add / at the end of /public/ or /preview/ to avoid 409 error
        const searchParams = new URLSearchParams(search)
        const returnUrl = searchParams.get('returnUrl')

        const pathname =
          location.pathname === '/'
            ? '/public/'
            : joinPath(location.pathname, '')
        const url = await fetchURL(
          client,
          {
            id: fileId
          },
          {
            driveId,
            pathname,
            returnUrl
          }
        )
        if (!isCurrent) return
        setFetchStatus('loaded')
        replaceLocation(url)
      } catch (_error) {
        if (isCurrent) setFetchStatus('failed')
      }
    }

    if (fileId) {
      void fetchNoteUrl(fileId)
    }
    return (): void => {
      isCurrent = false
    }
  }, [search, fileId, driveId, client])

  return (
    <DummyLayout>
      {fetchStatus === 'failed' && (
        <Empty
          icon={<Icon icon={SadCozy} color="var(--primaryColor)" />}
          title={t('PublicNoteRedirect.error.title')}
          text={t('PublicNoteRedirect.error.subtitle')}
        />
      )}
      {fetchStatus !== 'failed' && (
        <div className="u-pos-absolute u-top-0 u-bottom-0 u-left-0 u-right-0 u-flex u-flex-items-center u-flex-justify-center">
          <CircularProgress size={80} />
        </div>
      )}
    </DummyLayout>
  )
}

export { PublicNoteRedirect }
