import cx from 'classnames'
import React from 'react'

import TableCell from 'cozy-ui/transpiled/react/TableCell'
import TableRow from 'cozy-ui/transpiled/react/TableRow'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import styles from '@/styles/filelist.styl'

import FilenameInput from '@/modules/filelist/FilenameInput'
import { Empty as EmptyCell, LastUpdate } from '@/modules/filelist/cells'
import FileThumbnail from '@/modules/filelist/icons/FileThumbnail'

const AddFolderRow = ({ onSubmit, onAbort }) => {
  const { isMobile } = useBreakpoints()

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
        className={cx(
          styles['fil-content-cell'],
          styles['fil-file-thumbnail'],
          {
            'u-pl-0': !isMobile
          }
        )}
      >
        <FileThumbnail file={{ type: 'directory' }} />
      </TableCell>
      <TableCell
        component="div"
        className={cx(styles['fil-content-cell'], styles['fil-content-file'])}
      >
        <FilenameInput onSubmit={onSubmit} onAbort={onAbort} />
      </TableCell>
      {!isMobile && (
        <>
          <LastUpdate />
          <EmptyCell className={styles['fil-content-size']} />
          <EmptyCell className={styles['fil-content-status']} />
        </>
      )}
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
