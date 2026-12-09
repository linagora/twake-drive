import React from 'react'

import { Icon, Palette } from '@linagora/twake-icons'
import ActionsMenuItem from 'cozy-ui/transpiled/react/ActionsMenu/ActionsMenuItem'
import ListItemIcon from 'cozy-ui/transpiled/react/ListItemIcon'
import ListItemText from 'cozy-ui/transpiled/react/ListItemText'
import { useI18n } from 'twake-i18n'

import { useModalContext } from '@/lib/ModalContext'
import { LazyFolderCustomizerModal as FolderCustomizerModal } from '@/modules/views/Folder/LazyFolderCustomizerModal'

const PersonalizeFolderItem = ({
  displayedFolder,
  hasWriteAccess,
  onClose
}) => {
  const { t } = useI18n()
  const { pushModal, popModal } = useModalContext()

  if (
    !hasWriteAccess ||
    !displayedFolder ||
    displayedFolder.type !== 'directory'
  ) {
    return null
  }

  const handleClick = () => {
    pushModal(
      <FolderCustomizerModal
        folderId={displayedFolder.id}
        driveId={displayedFolder.driveId}
        onClose={() => {
          popModal()
          onClose?.()
        }}
      />
    )
  }

  return (
    <ActionsMenuItem onClick={handleClick}>
      <ListItemIcon>
        <Icon icon={Palette} />
      </ListItemIcon>
      <ListItemText primary={t('actions.personalizeFolder.label')} />
    </ActionsMenuItem>
  )
}

export default PersonalizeFolderItem
