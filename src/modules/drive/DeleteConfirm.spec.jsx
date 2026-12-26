import { render, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'

import { DeleteConfirm } from './DeleteConfirm'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { trashFiles } from '@/modules/actions/utils'
import { PublicProvider } from '@/modules/public/PublicProvider'

const setSelectedItems = jest.fn()

jest.mock('modules/selection/SelectionProvider', () => ({
  ...jest.requireActual('modules/selection/SelectionProvider'),
  useSelectionContext: () => ({
    setSelectedItems
  })
}))

jest.mock('modules/actions/utils', () => ({
  trashFiles: jest.fn().mockResolvedValue({})
}))

describe('DeleteConfirm', () => {
  beforeEach(() => jest.clearAllMocks())

  const setup = (files, { isPublic = false } = {}) => {
    const client = createMockClient({})
    const afterConfirmation = jest.fn()
    const onClose = jest.fn()

    const renderResult = render(
      <PublicProvider isPublic={isPublic}>
        <AppLike client={client}>
          <DeleteConfirm
            files={files}
            afterConfirmation={afterConfirmation}
            onClose={onClose}
          />
        </AppLike>
      </PublicProvider>
    )

    return { client, afterConfirmation, onClose, ...renderResult }
  }

  // Intent: confirming Remove sends the listed files to the Trash
  it('sends the files to the Trash on confirmation', async () => {
    const files = [generateFile({ i: '10', type: 'file' })]
    const { client, afterConfirmation, onClose, getByText } = setup(files)

    expect(getByText('Delete foobar10?')).toBeInTheDocument()
    fireEvent.click(getByText('Remove'))

    expect(onClose).toHaveBeenCalled()
    expect(trashFiles).toHaveBeenCalledWith(
      client,
      files,
      expect.objectContaining({})
    )
    await waitFor(() => expect(afterConfirmation).toHaveBeenCalled())
  })

  // Intent: a removed file leaves the selection, the others stay selected
  it('removes only the deleted file from selection', async () => {
    const files = Array.from({ length: 3 }, (_, i) =>
      generateFile({ i: i + 1, type: 'file' })
    )
    const { getByText } = setup([files[1]])

    fireEvent.click(getByText('Remove'))

    await waitFor(() => expect(setSelectedItems).toHaveBeenCalled())
    const update = setSelectedItems.mock.calls[0][0]
    expect(
      update({
        [files[0].id]: files[0],
        [files[1].id]: files[1],
        [files[2].id]: files[2]
      })
    ).toEqual({ [files[0].id]: files[0], [files[2].id]: files[2] })
  })

  // Intent: https://github.com/linagora/twake-drive/issues/4604
  it('promises a restore to a signed-in user', () => {
    const { queryByText } = setup([generateFile({ i: '1', type: 'file' })])

    expect(
      queryByText('You can still restore it whenever you want.')
    ).toBeInTheDocument()
  })

  // Intent: https://github.com/linagora/twake-drive/issues/4604
  it('promises no restore to the visitor of a public link', () => {
    const { queryByText } = setup([generateFile({ i: '1', type: 'file' })], {
      isPublic: true
    })

    expect(queryByText('It will be moved to the Trash.')).toBeInTheDocument()
    expect(queryByText('You can still restore it whenever you want.')).toBe(
      null
    )
  })
})
