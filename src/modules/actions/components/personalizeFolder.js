import React from 'react'

import { Palette } from '@linagora/twake-icons'
import { makeAction } from 'cozy-ui/transpiled/react/ActionsMenu/Actions/makeAction'

import { LazyFolderCustomizerModal as FolderCustomizerModal } from '../../views/Folder/LazyFolderCustomizerModal'

const personalizeFolder = ({
  t,
  pushModal,
  popModal,
  driveId,
  hasWriteAccess,
  onClose
}) => {
  const icon = Palette
  const label = t('actions.personalizeFolder.label')

  return makeAction({
    name: 'personalizeFolder',
    label,
    icon,
    displayCondition: docs =>
      hasWriteAccess &&
      docs.length === 1 &&
      docs[0].type === 'directory' &&
      !driveId,
    action: docs => {
      if (docs.length === 1 && docs[0].type === 'directory') {
        const folderId = docs[0]._id

        pushModal(
          <FolderCustomizerModal
            folderId={folderId}
            driveId={driveId}
            onClose={() => {
              popModal()
              onClose?.()
            }}
          />
        )
      }
    }
  })
}

export { personalizeFolder }
