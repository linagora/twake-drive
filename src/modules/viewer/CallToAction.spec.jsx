import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React from 'react'

import CallToAction from './CallToAction'

import {
  isClientAlreadyInstalled,
  NOVIEWER_DESKTOP_CTA
} from '@/components/pushClient'

jest.mock('config/config.json', () => ({
  promoteApp: { isActivated: true }
}))
jest.mock('components/pushClient', () => ({
  getDesktopAppDownloadLink: jest.fn().mockReturnValue('https://twake.app'),
  isClientAlreadyInstalled: jest.fn().mockResolvedValue(false),
  isLinux: jest.fn(),
  NOVIEWER_DESKTOP_CTA: 'noviewer_desktop_cta'
}))

describe('CallToAction', () => {
  beforeEach(() => {
    localStorage.clear()
    isClientAlreadyInstalled.mockResolvedValue(false)
  })

  it('should stay hidden once it has been closed', async () => {
    // Given
    const { container, unmount } = render(<CallToAction t={key => key} />)
    await screen.findByText('Viewer.noviewer.cta.saveTime')

    // When
    fireEvent.click(container.querySelector('svg'))
    unmount()
    isClientAlreadyInstalled.mockClear()
    render(<CallToAction t={key => key} />)

    // Then
    expect(localStorage.getItem(NOVIEWER_DESKTOP_CTA)).toBe('true')
    expect(isClientAlreadyInstalled).not.toHaveBeenCalled()
    expect(screen.queryByText('Viewer.noviewer.cta.saveTime')).toBe(null)
  })

  it('should use rel="noreferrer" (which implies rel="noopener", because it is a security risk', async () => {
    // When
    const { container } = render(<CallToAction t={jest.fn()} />)

    // Then
    await waitFor(() =>
      expect(container.querySelector('a[target="_blank"]')).toHaveAttribute(
        'rel',
        'noreferrer'
      )
    )
  })
})
