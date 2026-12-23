import React, { forwardRef, useEffect, useState } from 'react'

import { useClient } from 'cozy-client'
import { Intents } from 'cozy-interapp'
import { Dialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import Grow from 'cozy-ui/transpiled/react/Grow'
import Typography from 'cozy-ui/transpiled/react/Typography'
import IntentIframe from 'cozy-ui-plus/dist/Intent/IntentIframe'
import { useI18n } from 'twake-i18n'

import styles from './styles.styl'

import { isProtectedPointer } from '@/modules/externalApps/pointerApps'

// cozy-interapp waits for the `ready` of the service forever: a service that
// never loads would leave an empty dialog
const READY_TIMEOUT = 20000

// cozy-ui slides in a full-screen dialog and grows the others: two transition
// components, so turning a phone remounts the dialog and reloads the frame of
// the app with what was typed in it. One transition keeps it mounted.
const StableTransition = forwardRef(
  ({ fullScreen, isFullscreen, ...props }, ref) => <Grow ref={ref} {...props} />
)
StableTransition.displayName = 'StableTransition'

/** Shares a legacy pointer through its owning app, using the legacy document ID. */
export const PointerShareDialog = ({
  file,
  ownerSlug,
  onClose,
  unavailable: isAppUnknown = false
}) => {
  const client = useClient()
  const { t } = useI18n()
  const createOwnerIntent = (action, type, data) =>
    new Intents({ client }).create(action, type, {
      ...data,
      filteredServices: service => service.slug === ownerSlug
    })
  // The app does not answer: nothing is changed, the dialog says so (F1)
  const [unavailable, setUnavailable] = useState(isAppUnknown)
  const [ready, setReady] = useState(false)
  const canShare =
    !unavailable && !isProtectedPointer(file) && Boolean(ownerSlug)

  useEffect(() => {
    if (ready || !canShare) return undefined
    const timer = setTimeout(() => setUnavailable(true), READY_TIMEOUT)
    return () => clearTimeout(timer)
  }, [ready, canShare])

  return (
    <Dialog
      open
      size="large"
      title={t('Files.share.cta')}
      onClose={onClose}
      TransitionComponent={StableTransition}
      content={
        !canShare ? (
          <Typography variant="body1">
            {t(
              'Files.share.unavailable',
              'Sharing is unavailable for the moment. Nothing has been changed.'
            )}
          </Typography>
        ) : (
          <div className={styles['pointer-share-intent']}>
            <IntentIframe
              create={createOwnerIntent}
              action="SHARE"
              type={file.mime}
              data={{ externalId: file.metadata.externalId }}
              onCancel={onClose}
              onTerminate={onClose}
              onReadyToUse={() => setReady(true)}
              onError={() => setUnavailable(true)}
            />
          </div>
        )
      }
    />
  )
}
