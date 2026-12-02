import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient, useQuery } from 'cozy-client'

import AppLike from 'test/components/AppLike'
import { officeDoc } from 'test/data'

import FallbackViewer from '@/modules/views/OnlyOffice/FallbackViewer'
import { OnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'
import { FileDeletedModal } from '@/modules/views/OnlyOffice/components/FileDeletedModal'

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: ({ onCloseRequest }) => (
    <button type="button" onClick={onCloseRequest}>
      Close the viewer
    </button>
  )
}))

const setup = children => {
  const onIntentEnd = jest.fn()
  render(
    <AppLike client={createMockClient({})}>
      <OnlyOfficeContext.Provider
        value={{ fileId: officeDoc.id, isInIntent: true, onIntentEnd }}
      >
        {children}
      </OnlyOfficeContext.Provider>
    </AppLike>
  )
  return { onIntentEnd }
}

describe('The end of the open intent', () => {
  it('comes with the closing of the viewer', () => {
    useQuery.mockReturnValue({ data: officeDoc, fetchStatus: 'loaded' })
    const { onIntentEnd } = setup(<FallbackViewer />)

    fireEvent.click(screen.getByText('Close the viewer'))

    expect(onIntentEnd).toHaveBeenCalledTimes(1)
  })

  it('comes with giving up a deleted file', () => {
    const { onIntentEnd } = setup(<FileDeletedModal />)

    fireEvent.click(screen.getByRole('button', { name: 'Undo changes' }))

    expect(onIntentEnd).toHaveBeenCalledTimes(1)
  })

  it('does not come with an error, which offers no reload of the frame', () => {
    useQuery.mockReturnValue({ data: null, fetchStatus: 'failed' })
    const { onIntentEnd } = setup(<FallbackViewer />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBe(null)
    expect(onIntentEnd).not.toHaveBeenCalled()
  })
})
