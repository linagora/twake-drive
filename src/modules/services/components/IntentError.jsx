import React from 'react'

import Box from 'cozy-ui/transpiled/react/Box'
import Button from 'cozy-ui/transpiled/react/Buttons'
import Empty from 'cozy-ui/transpiled/react/Empty'
import { useI18n } from 'twake-i18n'

import EmptyIcon from '@/assets/icons/icon-folder-broken.svg'

/**
 * An error in the frame of an intent. Unlike `Oops`, it never reloads the
 * frame, which would end the intent.
 *
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.text]
 * @param {Function} [props.onRetry] - Shows a retry button
 */
const IntentError = ({ title, text, onRetry }) => {
  const { t } = useI18n()

  return (
    <Box role="alert" className="u-h-100 u-w-100" bgcolor="background.paper">
      <Empty icon={EmptyIcon} title={title} text={text}>
        {onRetry ? (
          <Button label={t('Viewer.loading.retry')} onClick={onRetry} />
        ) : null}
      </Empty>
    </Box>
  )
}

export default IntentError
