import cx from 'classnames'
import React from 'react'
import { Link, useLocation } from 'react-router-dom'

import { isDirectory } from 'cozy-client/dist/models/file'
import MidEllipsis from 'cozy-ui/transpiled/react/MidEllipsis'
import TableCell from 'cozy-ui/transpiled/react/TableCell'
import { useI18n } from 'twake-i18n'

import { FileNameLabel } from './FileNameLabel'

import styles from '@/styles/filelist.styl'

import { useViewSwitcherContext } from '@/lib/ViewSwitcherContext'
import RenameInput from '@/modules/drive/RenameInput'
import { isPendingPointerCopy } from '@/modules/externalApps/pointerApps'
import { useParentFolderPath } from '@/modules/filelist/FileParentFolderContext'
import CopyingLabel from '@/modules/filelist/cells/CopyingLabel'
import {
  getFileNameAndExtension,
  makeFileMetadata
} from '@/modules/filelist/helpers'
import { getSharingsRootRoute } from '@/modules/views/Sharings/routes'

const FileName = ({
  attributes,
  isRenaming,
  interactive,
  withFilePath,
  isMobile,
  formattedSize,
  formattedUpdatedAt,
  refreshFolderContent,
  isInSyncFromSharing
}) => {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const { viewType } = useViewSwitcherContext()
  const classes = cx(
    styles['fil-content-cell'],
    styles['fil-content-file'],
    { [styles['fil-content-file-openable']]: !isRenaming && interactive },
    { [styles['fil-content-row-disabled']]: isInSyncFromSharing },
    { [styles['fil-content-grid-view']]: viewType === 'grid' }
  )

  const { title, filename, extension } = getFileNameAndExtension(attributes, t)
  const getParentFolderPath = useParentFolderPath()
  const parentFolderPath = getParentFolderPath(attributes)
  const isCopying = isPendingPointerCopy(attributes)

  return (
    <TableCell component="div" className={classes}>
      {isRenaming ? (
        <RenameInput
          file={attributes}
          refreshFolderContent={refreshFolderContent}
        />
      ) : (
        <div className={styles['fil-file']}>
          <FileNameLabel
            title={title}
            filename={filename}
            extension={extension}
          />
          {isCopying && <CopyingLabel />}
          {!isCopying &&
            withFilePath &&
            parentFolderPath &&
            (isMobile ? (
              <div
                className={styles['fil-file-description']}
                title={filename + extension}
              >
                <MidEllipsis
                  className={styles['fil-file-description--path']}
                  text={parentFolderPath}
                />
              </div>
            ) : (
              <Link
                to={
                  attributes.driveId
                    ? getSharingsRootRoute(pathname)
                    : `/folder/${attributes.dir_id}`
                }
                // Please do not modify the className as it is used in event handling, see FileOpener#46
                className={styles['fil-file-path']}
              >
                <MidEllipsis text={parentFolderPath} />
              </Link>
            ))}
          {!isCopying &&
            !withFilePath &&
            (isDirectory(attributes) || (
              <div className={styles['fil-file-infos']}>
                {makeFileMetadata(formattedUpdatedAt, formattedSize)}
              </div>
            ))}
        </div>
      )}
    </TableCell>
  )
}

export default FileName
