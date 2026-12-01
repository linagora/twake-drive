import PropTypes from 'prop-types'
import React, { useCallback, useState } from 'react'

import { Icon, Forbidden, Trash } from '@linagora/twake-icons'
import { useClient } from 'cozy-client'
import Buttons from 'cozy-ui/transpiled/react/Buttons'
import { ConfirmDialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import List from 'cozy-ui/transpiled/react/List'
import ListItem from 'cozy-ui/transpiled/react/ListItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { destroyFileVersion } from '@/lib/versions'
import { buildFileVersionsQuery } from '@/queries'

export const DeleteVersionConfirm = ({ file, version, onClose }) => {
  const { t, f } = useI18n()
  const client = useClient()
  const { showAlert } = useAlert()
  const [isBusy, setBusy] = useState(false)

  const onDelete = useCallback(async () => {
    try {
      setBusy(true)
      await destroyFileVersion({ client, driveId: file.driveId, version })
      if (file.driveId) {
        // A member gets no realtime event for drive files, and refetching would
        // hide the history while it loads, so the store is updated instead.
        client.dispatch(
          file.old_versions.updateRelationshipData(relationship => ({
            ...relationship,
            data: (relationship?.data ?? []).filter(
              ref => ref._id !== version._id
            )
          }))
        )
      } else {
        client.resetQuery(buildFileVersionsQuery(file._id).options.as)
      }
      // Only on success: a failed deletion leaves the dialog open so the user
      // can retry without reopening it from the version list.
      onClose()
    } catch (_e) {
      showAlert({
        message: t('History.deleteVersion.error'),
        severity: 'error'
      })
    } finally {
      setBusy(false)
    }
  }, [client, file, version, onClose, showAlert, t])

  const fileCollection = client.collection('io.cozy.files', {
    driveId: file.driveId
  })

  return (
    <ConfirmDialog
      open={true}
      onClose={onClose}
      title={t('History.deleteVersion.title')}
      content={
        <List>
          <ListItem gutters="disabled" size="small" ellipsis={false}>
            <ListItemIcon>
              <Icon icon={Trash} />
            </ListItemIcon>
            <ListItemText
              primary={t('History.deleteVersion.version', {
                date: f(version.updated_at, 'dd LLLL - HH:mm'),
                size: fileCollection.getBeautifulSize(version)
              })}
            />
          </ListItem>
          <ListItem gutters="disabled" size="small" ellipsis={false}>
            <ListItemIcon>
              <Icon icon={Forbidden} />
            </ListItemIcon>
            <ListItemText primary={t('History.deleteVersion.irreversible')} />
          </ListItem>
        </List>
      }
      actions={
        <>
          <Buttons
            variant="secondary"
            onClick={onClose}
            label={t('History.deleteVersion.cancel')}
          />
          <Buttons
            busy={isBusy}
            color="error"
            label={t('History.deleteVersion.confirm')}
            onClick={onDelete}
          />
        </>
      }
    />
  )
}

DeleteVersionConfirm.propTypes = {
  file: PropTypes.object.isRequired,
  version: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired
}
