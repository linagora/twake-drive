import { render, fireEvent, act, screen } from '@testing-library/react'
import React from 'react'
import { useNavigate } from 'react-router-dom'

import { createMockClient } from 'cozy-client'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { TrashToolbar } from './TrashToolbar'
import AppLike from 'test/components/AppLike'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  __esModule: true,
  default: jest.fn(),
  useBreakpoints: jest.fn()
}))

// The real sheet warns in jsdom, which fails the run
jest.mock('cozy-ui/transpiled/react/BottomSheet', () => ({ children }) => (
  <>{children}</>
))

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: jest.fn()
}))

describe('TrashToolbar', () => {
  it('asks for confirmation before emptying the trash', async () => {
    const mockClient = createMockClient({})
    const navigateMock = jest.fn()

    useBreakpoints.mockReturnValue({ isMobile: false })
    useNavigate.mockReturnValue(navigateMock)

    render(
      <AppLike client={mockClient}>
        <TrashToolbar />
      </AppLike>
    )

    const emptyTrashButton = screen.getByText('Empty trash')
    act(() => {
      fireEvent.click(emptyTrashButton)
    })

    expect(navigateMock).toHaveBeenCalledTimes(1)
    expect(navigateMock).toHaveBeenCalledWith('empty')
  })

  // Intent: https://github.com/linagora/twake-drive/issues/4373
  const setup = ({ isMobile, isTrashEmpty }) => {
    useBreakpoints.mockReturnValue({ isMobile })
    useNavigate.mockReturnValue(jest.fn())

    render(
      <AppLike client={createMockClient({})}>
        <TrashToolbar isTrashEmpty={isTrashEmpty} />
      </AppLike>
    )
  }

  it('disables the button when the Bin is empty', () => {
    setup({ isMobile: false, isTrashEmpty: true })

    expect(screen.getByRole('button', { name: 'Empty trash' })).toBeDisabled()
  })

  it.each([
    [false, 1],
    [true, 0]
  ])(
    'on mobile with an empty Bin %s, offers %i Empty trash entries',
    (isTrashEmpty, count) => {
      setup({ isMobile: true, isTrashEmpty })

      fireEvent.click(screen.getByTestId('more-button'))

      expect(screen.getByText('Select items')).toBeInTheDocument()
      expect(screen.queryAllByText('Empty trash')).toHaveLength(count)
    }
  )
})
