import { render, waitFor } from '@testing-library/react'
import React from 'react'

import { CustomizedIcon } from './CustomizedIcon'

// The folder is one svg, its icon another
const countSvgs = container => container.querySelectorAll('svg').length

describe('CustomizedIcon', () => {
  it('shows the icon of an app folder at once', () => {
    const { container } = render(<CustomizedIcon selectedIcon="Email" />)
    expect(countSvgs(container)).toBe(2)
  })

  it('shows an icon picked by the user once the index of icons is loaded', async () => {
    const { container } = render(<CustomizedIcon selectedIcon="Album" />)
    await waitFor(() => expect(countSvgs(container)).toBe(2))
  })

  it('shows the folder alone without an icon', () => {
    const { container } = render(<CustomizedIcon />)
    expect(countSvgs(container)).toBe(1)
  })
})
