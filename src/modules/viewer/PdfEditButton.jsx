import React from 'react'

import Button from 'cozy-ui/transpiled/react/Buttons'
import { useI18n } from 'twake-i18n'

export const PdfEditButton = ({ file, opener }) => {
  const { t } = useI18n()
  return (
    <Button
      variant="secondary"
      label={t('Viewer.editPdf')}
      data-testid="pdf-edit-button"
      onClick={() => opener(file)}
    />
  )
}
