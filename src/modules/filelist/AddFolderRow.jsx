import cx from 'classnames'
import React from 'react'

import TableCell from 'cozy-ui/transpiled/react/TableCell'
import TableRow from 'cozy-ui/transpiled/react/TableRow'

import styles from '@/styles/filelist.styl'

import FilenameInput from '@/modules/filelist/FilenameInput'
import FileThumbnail from '@/modules/filelist/icons/FileThumbnail'

const AddFolderRow = ({ onSubmit, onAbort }) => {
  return (
    <TableRow component="div" className={styles['fil-content-row']}>
      <TableCell
        component="div"
        className={cx(
          styles['fil-content-cell'],
          styles['fil-content-file-select']
        )}
      />
      <TableCell
        component="div"
        className={cx(styles['fil-content-cell'], styles['fil-file-thumbnail'])}
      >
        <FileThumbnail file={{ type: 'directory' }} />
      </TableCell>
      <TableCell
        component="div"
        className={cx(styles['fil-content-cell'], styles['fil-content-file'])}
      >
        <FilenameInput onSubmit={onSubmit} onAbort={onAbort} />
      </TableCell>
      <TableCell
        component="div"
        className={cx(
          styles['fil-content-cell'],
          styles['fil-content-file-action']
        )}
      />
    </TableRow>
  )
}

export { AddFolderRow }
