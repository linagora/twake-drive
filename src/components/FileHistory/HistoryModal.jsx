import get from 'lodash/get'
import PropTypes from 'prop-types'
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useClient, useCapabilities } from 'cozy-client'
import { generateFileNameForRevision } from 'cozy-client/dist/models/file'
import { useSharingContext } from 'cozy-sharing'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import { Dialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import List from 'cozy-ui/transpiled/react/List'
import Typography from 'cozy-ui/transpiled/react/Typography'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import { DeleteVersionConfirm } from './DeleteVersionConfirm'
import { HistoryRow } from './HistoryRow'
import styles from './styles.styl'

import { showDownloadError } from '@/modules/actions/utils'

const formatDate = (date, f) => {
  return f(date, 'dd LLLL - HH:mm')
}

// Ignores the format cozy-client asks for: it is a moment.js one that
// date-fns rejects. No colon, which file names cannot hold on Windows.
const makeRevisionFileName = (file, revision, f) =>
  generateFileNameForRevision(file, revision, date =>
    f(date, "dd LLLL - HH'h'mm")
  )

const VersioningCaption = ({ fetchStatus, isFileVersioningEnabled, t }) => {
  if (fetchStatus === 'loading') return <span>{t('History.loading')}</span>
  if (fetchStatus === 'loaded' && isFileVersioningEnabled) {
    return <span>{t('History.description')}</span>
  }
  return <span>{t('History.noFileVersionEnabled')}</span>
}

export const HistoryModal = ({ file, revisions, revisionsFetchStatus }) => {
  const client = useClient()
  const { t, f } = useI18n()
  const navigate = useNavigate()
  const { showAlert } = useAlert()
  const { hasWriteAccess } = useSharingContext()
  const [versionToDelete, setVersionToDelete] = useState(null)

  const fileCollection = client.collection('io.cozy.files', {
    driveId: file.driveId
  })
  const download = (...args) =>
    fileCollection
      .download(...args)
      .catch(error => showDownloadError(error, { showAlert, t }))
  const capabilities = useCapabilities(client)
  const isFileVersioningEnabled = get(
    capabilities,
    'capabilities.file_versioning'
  )
  // Mirrors how file actions gate on the containing folder, since a file
  // shared through its parent is not keyed by its own id.
  const canDeleteVersions = hasWriteAccess(file.dir_id, file.driveId)

  return (
    <>
      <Dialog
        onClose={() => navigate('..')}
        open={true}
        title={file.name}
        content={
          <>
            <Typography variant="caption" className={styles.HistoryRowCaption}>
              <VersioningCaption
                fetchStatus={capabilities.fetchStatus}
                isFileVersioningEnabled={isFileVersioningEnabled}
                t={t}
              />
            </Typography>
            <List>
              <HistoryRow
                tag={t('History.current_version')}
                primaryText={formatDate(file.updated_at, f)}
                secondaryText={fileCollection.getBeautifulSize(file)}
                onDownload={() => download(file)}
              />
              {revisionsFetchStatus === 'loaded' &&
                revisions.map(revision => (
                  <HistoryRow
                    key={revision._id}
                    primaryText={formatDate(revision.updated_at, f)}
                    secondaryText={fileCollection.getBeautifulSize(revision)}
                    onDownload={() =>
                      download(
                        file,
                        revision.id,
                        makeRevisionFileName(file, revision, f)
                      )
                    }
                    onDelete={
                      canDeleteVersions
                        ? () => setVersionToDelete(revision)
                        : undefined
                    }
                  />
                ))}
            </List>
            {revisionsFetchStatus === 'loading' && (
              <div className={styles.HistoryRowRevisionLoader}>
                <CircularProgress className="u-mh-half" size={80} />
              </div>
            )}
          </>
        }
      />
      {versionToDelete && (
        <DeleteVersionConfirm
          file={file}
          version={versionToDelete}
          onClose={() => setVersionToDelete(null)}
        />
      )}
    </>
  )
}

HistoryModal.propTypes = {
  file: PropTypes.object.isRequired,
  revisions: PropTypes.array,
  revisionsFetchStatus: PropTypes.string.isRequired
}
