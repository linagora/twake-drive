import React from 'react'

import Typography from 'cozy-ui/transpiled/react/Typography'
import { useI18n } from 'twake-i18n'

const PublicFileUnavailable = ({ messageKey }) => {
  const { t } = useI18n()
  return (
    <div
      data-testid="pointer-unavailable"
      className="u-flex u-flex-items-center u-flex-justify-center u-h-100 u-p-2"
    >
      <Typography variant="body1">{t(messageKey)}</Typography>
    </div>
  )
}

export default PublicFileUnavailable
