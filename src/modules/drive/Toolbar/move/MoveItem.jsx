import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'

import { Icon, Moveto } from '@linagora/twake-icons'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { navigateToModalWithMultipleFile } from '@/modules/actions/helpers'

const MoveItem = ({ displayedFolder, hasWriteAccess, onClick }) => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { isMobile } = useBreakpoints()

  if (!hasWriteAccess) {
    return null
  }

  const handleClick = () => {
    navigateToModalWithMultipleFile({
      files: [displayedFolder],
      pathname,
      navigate,
      path: 'move',
      search
    })
    onClick?.()
  }

  const label = isMobile
    ? t('SelectionBar.moveto_mobile')
    : t('SelectionBar.moveto')

  return (
    <ActionsMenuItem onClick={handleClick}>
      <ListItemIcon>
        <Icon icon={Moveto} />
      </ListItemIcon>
      <ListItemText primary={label} />
    </ActionsMenuItem>
  )
}

export default MoveItem
