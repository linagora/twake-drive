import cx from 'classnames'
import React from 'react'

import TableCell from 'cozy-ui/transpiled/react/TableCell'

import styles from '@/styles/filelist.styl'

const Empty = ({ className }) => {
  return (
    <TableCell
      component="div"
      className={cx(styles['fil-content-cell'], className)}
    >
      —
    </TableCell>
  )
}

export default Empty
