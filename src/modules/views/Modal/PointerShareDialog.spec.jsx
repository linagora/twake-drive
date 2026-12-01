import { render } from '@testing-library/react'
import React from 'react'

import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'

import { PointerShareDialog } from './PointerShareDialog'
import { TestI18n } from 'test/components/AppLike'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  __esModule: true,
  default: jest.fn()
}))

const mockFrameMounts = jest.fn()
jest.mock('cozy-ui-plus/dist/Intent/IntentIframe', () => () => {
  const { useEffect: useMountEffect } = jest.requireActual('react')
  useMountEffect(() => mockFrameMounts(), [])
  return <div>Frame of the app</div>
})

const file = {
  _id: 'pointer',
  mime: 'application/vnd.example.board',
  metadata: { externalId: 'b1' }
}

describe('PointerShareDialog', () => {
  beforeEach(() => {
    mockFrameMounts.mockClear()
  })

  it('keeps the frame of the app when a phone turns', () => {
    useBreakpoints.mockReturnValue({ isMobile: true })
    const { rerender } = render(
      <CozyTheme>
        <TestI18n>
          <PointerShareDialog file={file} onClose={jest.fn()} />
        </TestI18n>
      </CozyTheme>
    )

    useBreakpoints.mockReturnValue({ isMobile: false })
    rerender(
      <CozyTheme>
        <TestI18n>
          <PointerShareDialog file={file} onClose={jest.fn()} />
        </TestI18n>
      </CozyTheme>
    )

    expect(mockFrameMounts).toHaveBeenCalledTimes(1)
  })

  it('says sharing is unavailable without loading the app when asked to', () => {
    useBreakpoints.mockReturnValue({ isMobile: false })
    const { getByText } = render(
      <CozyTheme>
        <TestI18n>
          <PointerShareDialog file={file} onClose={jest.fn()} unavailable />
        </TestI18n>
      </CozyTheme>
    )

    expect(
      getByText(
        'Sharing is unavailable for the moment. Nothing has been changed.'
      )
    ).toBeInTheDocument()
    expect(mockFrameMounts).not.toHaveBeenCalled()
  })
})
