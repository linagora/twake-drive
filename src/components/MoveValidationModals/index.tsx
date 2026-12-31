import React from 'react'

import { useClipboardContext } from '@/contexts/ClipboardProvider'
import { MoveInsideSharedFolderModal } from '@/modules/move/MoveInsideSharedFolderModal'
import { MoveOutsideSharedFolderModal } from '@/modules/move/MoveOutsideSharedFolderModal'
import { MoveSharedFolderInsideAnotherModal } from '@/modules/move/MoveSharedFolderInsideAnotherModal'

const MoveValidationModals: React.FC = () => {
  const { moveValidationModal, hideMoveValidationModal } = useClipboardContext()

  if (!moveValidationModal.isVisible) {
    return null
  }

  const handleCancel = (): void => {
    if (moveValidationModal.onCancel) {
      moveValidationModal.onCancel()
    }
    hideMoveValidationModal()
  }

  const handleConfirm = async (): Promise<void> => {
    // Hide first: confirming may show the confirmation of the next share
    hideMoveValidationModal()
    await moveValidationModal.onConfirm?.()
  }

  /** This component renders move validation modals (MoveOutside/Inside/SharedInside)
   * triggered by keyboard shortcuts during cut/paste operations across different views
   */
  switch (moveValidationModal.type) {
    case 'moveOutside':
      return (
        <MoveOutsideSharedFolderModal
          entries={moveValidationModal.entries}
          onCancel={handleCancel}
          onConfirm={handleConfirm}
          driveId={moveValidationModal.entries[0]?.driveId}
        />
      )
    case 'moveInside':
      return (
        <MoveInsideSharedFolderModal
          entries={moveValidationModal.entries}
          folderId={moveValidationModal.targetFolder._id}
          onCancel={handleCancel}
          onConfirm={handleConfirm}
          driveId={moveValidationModal.targetFolder.driveId}
        />
      )
    case 'moveSharedInside':
      return (
        <MoveSharedFolderInsideAnotherModal
          entries={moveValidationModal.entries}
          folderId={moveValidationModal.targetFolder._id}
          onCancel={handleCancel}
          onConfirm={handleConfirm}
          driveId={moveValidationModal.targetFolder.driveId}
        />
      )
    default:
      return null
  }
}

export default MoveValidationModals
