import React, { useRef, useState } from 'react'
import { connect } from 'react-redux'
import { useOnline } from 'rooks'

import { useClient } from 'cozy-client'
import { splitFilename } from 'cozy-client/dist/models/file'
import { receiveQueryResult } from 'cozy-client/dist/store'
import Button from 'cozy-ui/transpiled/react/Buttons'
import { ConfirmDialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { abortRenaming } from './rename'

import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import FilenameInput from '@/modules/filelist/FilenameInput'

// If we set the _rev then CozyClient tries to update. Else
// it tries to create. A collection bypasses the store, and the file of a
// shared drive gets no realtime event: the store takes the response.
export const updateFileNameQuery = async (client, file, newName) => {
  const response = await client
    .collection('io.cozy.files', { driveId: file.driveId })
    .update({
      ...file,
      name: newName,
      _rev: file._rev || file.meta.rev
    })
  client.store.dispatch(receiveQueryResult(null, { data: response.data }))
  return response
}

export const RenameInput = ({
  onAbort,
  file,
  refreshFolderContent,
  className,
  style,
  withoutExtension
}) => {
  const client = useClient()
  const { showAlert } = useAlert()
  const { t } = useI18n()
  const [confirmedFileId, setConfirmedFileId] = useState(null)
  const opener = useRef(document.activeElement)
  const fileId = file._id || file.id

  const { filename, extension } = splitFilename(file)
  const name = withoutExtension ? filename : file.name
  const isOffline = useOnline() === false
  const needsConfirmation =
    isProtectedPointer(file) &&
    Boolean(file.driveId) &&
    confirmedFileId !== fileId

  if (needsConfirmation) {
    // The dialog would give focus back to its opener when Continue unmounts it,
    // blurring the new input and submitting the unchanged name. Only a
    // cancellation gives focus back, by hand.
    const cancel = () => {
      onAbort()
      opener.current?.focus?.()
    }
    return (
      <ConfirmDialog
        open
        disableRestoreFocus
        onClose={cancel}
        title={t('SelectionBar.rename')}
        content={t('sharedPointerWarning.rename')}
        actions={
          <>
            <Button
              variant="secondary"
              label={t('RenameModal.cancel')}
              onClick={cancel}
            />
            <Button
              variant="primary"
              label={t('RenameModal.continue')}
              onClick={() => setConfirmedFileId(fileId)}
            />
          </>
        }
      />
    )
  }

  return (
    <FilenameInput
      className={className}
      style={style}
      name={name}
      file={file}
      onSubmit={async newValue => {
        const newName = withoutExtension ? newValue + extension : newValue
        try {
          if (isOffline) {
            showAlert({
              message: t('alert.offline'),
              severity: 'error',
              duration: 4000
            })
          } else {
            await updateFileNameQuery(client, file, newName)
            if (refreshFolderContent) refreshFolderContent()
          }
        } catch (error) {
          if (
            error.message.includes(
              'NetworkError when attempting to fetch resource.'
            )
          ) {
            showAlert({
              message: t('upload.alert.network'),
              severity: 'error',
              duration: 4000
            })
          } else if (
            error.message.includes(
              'Invalid filename containing illegal character(s):'
            )
          ) {
            showAlert({
              message: t('alert.file_name_illegal_characters', {
                fileName: newName,
                characters: error.message.split(
                  'Invalid filename containing illegal character(s): '
                )[1]
              }),
              severity: 'error',
              duration: 4000
            })
          } else if (error.message.includes('Invalid filename:')) {
            showAlert({
              message: t('alert.file_name_illegal_name', { fileName: newName }),
              severity: 'error',
              duration: 4000
            })
          } else if (error.message.includes('Missing name argument')) {
            showAlert({
              message: t('alert.file_name_missing'),
              severity: 'error',
              duration: 4000
            })
          } else {
            showAlert({
              message: t('alert.file_name', { fileName: newName }),
              severity: 'error',
              duration: 4000
            })
          }
        } finally {
          onAbort()
        }
      }}
      onAbort={onAbort}
    />
  )
}

const mapDispatchToProps = dispatch => ({
  onAbort: () => dispatch(abortRenaming())
})

export default connect(null, mapDispatchToProps)(RenameInput)
