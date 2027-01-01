import compose from 'lodash/flowRight'
import PropTypes from 'prop-types'
import React from 'react'

import { Icon, Trash } from '@linagora/twake-icons'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { translate } from 'twake-i18n'

import deleteContainer from './delete'

const DeleteItem = ({
  t,
  isSharedWithMe,
  trashFolder,
  displayedFolder,
  onClick
}) => {
  const handleClick = () => {
    trashFolder(displayedFolder)
    onClick?.()
  }

  const label = isSharedWithMe ? t('toolbar.leave') : t('toolbar.trash')

  return (
    <ActionsMenuItem data-testid="fil-action-delete" onClick={handleClick}>
      <ListItemIcon>
        <Icon icon={Trash} color="var(--errorColor)" />
      </ListItemIcon>
      <ListItemText style={{ color: 'var(--errorColor)' }} primary={label} />
    </ActionsMenuItem>
  )
}

DeleteItem.propTypes = {
  t: PropTypes.func.isRequired,
  isSharedWithMe: PropTypes.bool.isRequired,
  trashFolder: PropTypes.func.isRequired,
  displayedFolder: PropTypes.object.isRequired,
  onClick: PropTypes.func
}

export default compose(translate(), deleteContainer)(DeleteItem)
