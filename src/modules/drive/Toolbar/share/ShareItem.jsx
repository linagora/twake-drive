import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'

import { Icon, Share } from '@linagora/twake-icons'
import { SharedDocument } from 'cozy-sharing'
import { AvatarList } from 'cozy-sharing/dist/components/Avatar/AvatarList'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useI18n } from 'twake-i18n'

import { getPathToShareDisplayedFolder } from '@/modules/drive/Toolbar/share/helpers'

const ShareItem = ({ displayedFolder, onClick }) => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

  const share = () => {
    navigate({ pathname: getPathToShareDisplayedFolder(pathname), search })
    onClick?.()
  }

  return (
    <SharedDocument docId={displayedFolder.id}>
      {({ isSharedWithMe, recipients, link }) => (
        <ActionsMenuItem onClick={share}>
          <ListItemIcon>
            <Icon icon={Share} />
          </ListItemIcon>
          <ListItemText
            primary={t(
              isSharedWithMe
                ? 'Files.share.sharedWithMe'
                : 'toolbar.menu_share_folder'
            )}
          />
          <AvatarList recipients={recipients} link={link} size="s" />
        </ActionsMenuItem>
      )}
    </SharedDocument>
  )
}

export default ShareItem
