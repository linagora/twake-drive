import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Icon, TrashDuotone } from '@linagora/twake-icons'
import { useClient, useQuery } from 'cozy-client'
import Alert from 'cozy-ui/transpiled/react/Alert'
import Buttons from 'cozy-ui/transpiled/react/Buttons'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import logger from '@/lib/logger'
import DestroyConfirm from '@/modules/trash/components/DestroyConfirm'
import { buildFileOrFolderByIdQuery } from '@/queries'

/**
 * @param {object} props
 * @param {string} props.fileId - Id of the file
 * @param {boolean} [props.isPublic]
 * @param {Function} [props.onDestroyed] - Called instead of going to the trash once the file is destroyed
 */
const TrashedBanner = ({ fileId, isPublic, onDestroyed }) => {
  const { t } = useI18n()
  const client = useClient()
  const navigate = useNavigate()
  const { showAlert } = useAlert()
  const { isMobile } = useBreakpoints()

  const fileQuery = buildFileOrFolderByIdQuery(fileId)
  const fileResult = useQuery(fileQuery.definition, fileQuery.options)

  const [isBusy, setBusy] = useState(false)
  const [isDestroyConfirmationDisplayed, setDestroyConfirmationDisplayed] =
    useState(false)

  const restore = async () => {
    try {
      await client.collection('io.cozy.files').restore(fileId)
      showAlert({
        message: t('TrashedBanner.restoreSuccess'),
        severity: 'secondary'
      })
    } catch (e) {
      logger.warn(`Error while restoring file ${fileId}`, e)
      showAlert({ message: t('TrashedBanner.restoreError'), severity: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const destroy = async () => {
    setDestroyConfirmationDisplayed(true)
  }

  const handleDestroyCancel = () => {
    setDestroyConfirmationDisplayed(false)
  }

  const handleDestroyConfirm = async () => {
    await client?.collection('io.cozy.files').deleteFilePermanently(fileId)
    showAlert({
      message: t('TrashedBanner.destroySuccess'),
      severity: 'secondary'
    })
    if (onDestroyed) return onDestroyed()
    navigate(`/trash/${fileResult.data.dir_id}`)
  }

  return (
    <>
      <Alert
        square
        severity="secondary"
        icon={<Icon icon={TrashDuotone} size={32} />}
        block={isMobile}
        action={
          !isPublic ? (
            <>
              <Buttons
                size="small"
                variant="text"
                label={t('TrashedBanner.restore')}
                onClick={restore}
                busy={isBusy}
              />
              <Buttons
                size="small"
                variant="text"
                label={t('TrashedBanner.destroy')}
                onClick={destroy}
                disabled={isBusy}
              />
            </>
          ) : null
        }
      >
        {t('TrashedBanner.text')}
      </Alert>
      {isDestroyConfirmationDisplayed ? (
        <DestroyConfirm
          files={[fileResult.data]}
          onConfirm={handleDestroyConfirm}
          onClose={handleDestroyCancel}
        />
      ) : null}
    </>
  )
}

export { TrashedBanner }
