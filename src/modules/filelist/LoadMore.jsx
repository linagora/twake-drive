import cx from 'classnames'
import PropTypes from 'prop-types'
import React from 'react'

import Buttons from 'cozy-ui/transpiled/react/Buttons'
import CircularProgress from 'cozy-ui/transpiled/react/CircularProgress'
import TableRow from 'cozy-ui/transpiled/react/TableRow'
import { translate } from 'twake-i18n'

import styles from '@/styles/filelist.styl'

const LoadMore = ({ onClick, isLoading, text }) => (
  <TableRow
    component="div"
    className={cx(styles['fil-content-row'], styles['fil-content-row--center'])}
  >
    <Buttons
      variant="secondary"
      onClick={onClick}
      label={isLoading ? <CircularProgress size={16} /> : text}
    />
  </TableRow>
)

LoadMore.propTypes = {
  onClick: PropTypes.func,
  isLoading: PropTypes.bool,
  text: PropTypes.string.isRequired
}

LoadMore.defaultProps = {
  onClick: null,
  isLoading: false
}
const withTranslation =
  BaseComponent =>
  // eslint-disable-next-line
  ({ t, ...props }) => <BaseComponent text={t('table.load_more')} {...props} />

export default translate()(withTranslation(LoadMore))
