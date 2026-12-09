import { render, renderHook, waitFor } from '@testing-library/react'
import React from 'react'

import { Album, Email } from '@linagora/twake-icons'

import { CustomizedIcon, useFolderIcon } from './CustomizedIcon'

describe('useFolderIcon', () => {
  it('gives the icon of an app folder at once', () => {
    const { result } = renderHook(() => useFolderIcon('Email'))
    expect(result.current).toBe(Email)
  })

  it('gives an icon picked by the user once the index of icons is loaded', async () => {
    const { result } = renderHook(() => useFolderIcon('Album'))
    await waitFor(() => expect(result.current).toBe(Album))
  })

  it('gives no icon for no name, or for an unknown one', async () => {
    expect(renderHook(() => useFolderIcon(undefined)).result.current).toBe(null)
    const { result } = renderHook(() => useFolderIcon('NotAnIcon'))
    await waitFor(() => expect(result.current).toBe(null))
  })
})

describe('CustomizedIcon', () => {
  it('renders the folder with the icon picked by the user', async () => {
    const { container } = render(
      <CustomizedIcon selectedIcon="Album" size={32} />
    )
    await waitFor(() =>
      expect(container.querySelectorAll('svg').length).toBeGreaterThan(1)
    )
  })
})
