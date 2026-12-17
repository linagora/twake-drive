import cx from 'classnames'
import React, { useCallback } from 'react'

import TableCell from 'cozy-ui/transpiled/react/TableCell'
import { useI18n } from 'twake-i18n'

import styles from '@/styles/filelist.styl'

const HeaderCell = ({
  label,
  css,
  attr,
  order = null,
  className,
  defaultOrder,
  onSort
}) => {
  const { t } = useI18n()
  const sortCallback = useCallback(
    () =>
      onSort &&
      onSort(attr, order ? (order === 'asc' ? 'desc' : 'asc') : defaultOrder),
    [onSort, attr, order, defaultOrder]
  )
  return (
    <TableCell
      component="div"
      onClick={sortCallback}
      className={cx(
        styles['fil-content-header'],
        styles[`fil-content-${css}`],
        className,
        {
          [styles['fil-content-header-sortableasc']]:
            onSort && order === null && defaultOrder === 'asc',
          [styles['fil-content-header-sortabledesc']]:
            onSort && order === null && defaultOrder === 'desc',
          [styles['fil-content-header-sortasc']]: onSort && order === 'asc',
          [styles['fil-content-header-sortdesc']]: onSort && order === 'desc'
        }
      )}
    >
      {t(`table.head_${label}`)}
    </TableCell>
  )
}

export default HeaderCell
