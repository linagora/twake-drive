import { fireEvent, render, screen } from '@testing-library/react'
import React, { useEffect } from 'react'

import { createMockClient } from 'cozy-client'

import MoveValidationModals from '.'
import AppLike from 'test/components/AppLike'

import { useClipboardContext } from '@/contexts/ClipboardProvider'

const fileOf = name => ({
  _id: name,
  name: `${name}.txt`,
  driveId: `${name}-drive`,
  path: `/${name}/${name}.txt`
})

// Confirming the first share shows the confirmation of the next one at once
const AskTwoShares = () => {
  const { showMoveValidationModal } = useClipboardContext()
  useEffect(() => {
    const askTeam = () =>
      showMoveValidationModal(
        'moveOutside',
        [fileOf('Team')],
        {},
        jest.fn(),
        jest.fn()
      )
    showMoveValidationModal(
      'moveOutside',
      [fileOf('Bills')],
      {},
      askTeam,
      jest.fn()
    )
  }, [showMoveValidationModal])
  return null
}

describe('MoveValidationModals', () => {
  it('lists both directly shared files in the same dialog', async () => {
    const target = { _id: 'target', name: 'Team' }
    const client = createMockClient({
      queries: {
        'io.cozy.files/target': { doctype: 'io.cozy.files', data: [target] }
      }
    })
    const AskAboutSharedItems = () => {
      const { showMoveValidationModal } = useClipboardContext()
      useEffect(() => {
        showMoveValidationModal(
          'moveSharedInside',
          [fileOf('Bills'), fileOf('Notes')],
          target,
          jest.fn(),
          jest.fn()
        )
      }, [showMoveValidationModal])
      return null
    }

    render(
      <AppLike
        client={client}
        sharingContextValue={{ byDocId: { Bills: {}, Notes: {} } }}
      >
        <AskAboutSharedItems />
        <MoveValidationModals />
      </AppLike>
    )

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Bills.txt')
    expect(dialog).toHaveTextContent('Notes.txt')
  })

  it('keeps the confirmation of the next share open', async () => {
    render(
      <AppLike client={createMockClient({})}>
        <AskTwoShares />
        <MoveValidationModals />
      </AppLike>
    )

    fireEvent.click(await screen.findByText('I understand'))

    expect(
      await screen.findByText('Moving outside the Team folder')
    ).toBeInTheDocument()
  })
})
