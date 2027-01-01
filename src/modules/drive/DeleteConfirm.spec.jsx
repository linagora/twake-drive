import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React, { useState } from 'react'

import { createMockClient } from 'cozy-client'
import { useI18n } from 'twake-i18n'

import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import RightClickFileMenu from '@/components/RightClick/RightClickFileMenu'
import { trash } from '@/modules/actions/trash'
import { trashFiles } from '@/modules/actions/utils'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'

jest.mock('modules/actions/utils', () => ({
  trashFiles: jest.fn().mockResolvedValue({})
}))

const FileList = ({ files, refresh }) => {
  const { t } = useI18n()
  const [modal, setModal] = useState(null)
  const {
    isSelectionBarVisible,
    selectedItems,
    showSelectionBar,
    toggleSelectedItem
  } = useSelectionContext()
  const trashAction = trash({
    t,
    refresh,
    hasWriteAccess: true,
    isOwner: () => true,
    pushModal: setModal,
    popModal: () => setModal(null)
  })

  return (
    <>
      <button onClick={showSelectionBar}>Select items</button>
      {files.map(file => (
        <RightClickFileMenu
          key={file._id}
          doc={file}
          actions={[{ trash: trashAction }]}
        >
          <div>
            <button onClick={() => toggleSelectedItem(file)}>
              {file.name}
            </button>
            <button onClick={() => trashAction.action([file])}>
              {`Trash ${file.name}`}
            </button>
          </div>
        </RightClickFileMenu>
      ))}
      {isSelectionBarVisible && (
        <div role="toolbar">
          {selectedItems.map(({ name }) => name).join(', ')}
        </div>
      )}
      {modal}
    </>
  )
}

describe('DeleteConfirm', () => {
  const trashed = generateFile({ i: 1 })
  const kept = generateFile({ i: 2 })

  const setup = () => {
    const client = createMockClient({})
    const refresh = jest.fn()

    render(
      <AppLike client={client}>
        <FileList files={[trashed, kept]} refresh={refresh} />
      </AppLike>
    )

    return { client, refresh }
  }

  const confirmTrash = async () => {
    expect(await screen.findByText('Delete foobar1?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
  }

  it('trashes the files once confirmed', async () => {
    const { client, refresh } = setup()

    fireEvent.click(screen.getByText('Trash foobar1.pdf'))
    await confirmTrash()

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(trashFiles).toHaveBeenCalledWith(
      client,
      [trashed],
      expect.objectContaining({})
    )
  })

  // Seen while fixing https://github.com/linagora/twake-drive/issues/4468
  it('leaves no selection bar after trashing a file from its right-click menu', async () => {
    setup()
    fireEvent.contextMenu(screen.getByText('foobar1.pdf'))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }))
    expect(screen.getByRole('toolbar', { hidden: true })).toHaveTextContent(
      'foobar1.pdf'
    )

    await confirmTrash()

    await waitFor(() => expect(screen.queryByRole('toolbar')).toBe(null))
  })

  it('leaves no empty selection bar after trashing a file that is not selected', async () => {
    setup()
    fireEvent.click(screen.getByText('Select items'))
    expect(screen.getByRole('toolbar')).toBeEmptyDOMElement()

    fireEvent.click(screen.getByText('Trash foobar1.pdf'))
    await confirmTrash()

    await waitFor(() => expect(screen.queryByRole('toolbar')).toBe(null))
  })

  it('removes only the trashed file from the selection', async () => {
    setup()
    fireEvent.click(screen.getByText('foobar1.pdf'))
    fireEvent.click(screen.getByText('foobar2.pdf'))
    expect(screen.getByRole('toolbar')).toHaveTextContent(
      'foobar1.pdf, foobar2.pdf'
    )

    fireEvent.click(screen.getByText('Trash foobar1.pdf'))
    await confirmTrash()

    await waitFor(() =>
      expect(screen.getByRole('toolbar')).toHaveTextContent(/^foobar2\.pdf$/)
    )
  })
})
