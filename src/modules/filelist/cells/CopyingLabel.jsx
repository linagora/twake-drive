import React from 'react'

import Typography from 'cozy-ui/transpiled/react/Typography'
import { useI18n } from 'twake-i18n'

// Not fil-file-infos: the stylesheet hides that line on desktop
const CopyingLabel = () => {
  const { t } = useI18n()

  return (
    <Typography
      component="div"
      variant="caption"
      color="textSecondary"
      data-testid="fil-file-copying"
    >
      {t('Files.pointer.copying')}
    </Typography>
  )
}

export default CopyingLabel
