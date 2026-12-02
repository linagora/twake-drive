import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'

import { TrashedBanner } from './TrashedBanner'

const mockNavigate = jest.fn()
const mockDeleteFilePermanently = jest.fn()

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate
}))
jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useClient: () => ({
    collection: () => ({ deleteFilePermanently: mockDeleteFilePermanently })
  }),
  useQuery: () => ({ data: { _id: 'file-1', dir_id: 'dir-1' } })
}))
jest.mock('cozy-ui/transpiled/react/providers/Alert', () => ({
  useAlert: () => ({ showAlert: jest.fn() })
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  default: () => ({ isMobile: false })
}))
jest.mock('twake-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
jest.mock('@/modules/trash/components/DestroyConfirm', () => ({
  __esModule: true,
  default: ({ onClose, onConfirm }) => (
    <div role="dialog">
      <button type="button" onClick={onClose}>
        Cancel
      </button>
      <button
        type="button"
        onClick={() => {
          onClose()
          return onConfirm()
        }}
      >
        Destroy for good
      </button>
    </div>
  )
}))

describe('TrashedBanner', () => {
  beforeEach(() => jest.clearAllMocks())

  it('asks before destroying, and stays on cancel', async () => {
    render(<TrashedBanner fileId="file-1" />)

    fireEvent.click(screen.getByText('TrashedBanner.destroy'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('Cancel'))
    expect(screen.queryByRole('dialog')).toBe(null)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('goes to the trash once the file is destroyed', async () => {
    render(<TrashedBanner fileId="file-1" />)

    fireEvent.click(screen.getByText('TrashedBanner.destroy'))
    fireEvent.click(screen.getByText('Destroy for good'))

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/trash/dir-1')
    )
    expect(mockDeleteFilePermanently).toHaveBeenCalledWith('file-1')
  })

  it('leaves the trash to the caller once the file is destroyed', async () => {
    const onDestroyed = jest.fn()
    render(<TrashedBanner fileId="file-1" onDestroyed={onDestroyed} />)

    fireEvent.click(screen.getByText('TrashedBanner.destroy'))
    fireEvent.click(screen.getByText('Destroy for good'))

    await waitFor(() => expect(onDestroyed).toHaveBeenCalled())
    expect(mockNavigate).not.toHaveBeenCalled()
  })
})
