import { render, screen } from '@testing-library/react'
import React from 'react'

import SuggestionItemSnippet from './SuggestionItemSnippet'

describe('SuggestionItemSnippet', () => {
  it('marks the matched words, counted in UTF-16 code units', () => {
    const { container } = render(
      <SuggestionItemSnippet text="😀 Sales invoices" ranges={[[9, 8]]} />
    )
    const marks = container.querySelectorAll('.u-primaryColor')
    expect([...marks].map(mark => mark.textContent)).toEqual(['invoices'])
    expect(container.textContent).toBe('😀 Sales invoices')
  })

  it('skips the ranges that overlap or go past the text', () => {
    const { container } = render(
      <SuggestionItemSnippet
        text="Sales invoices"
        ranges={[
          [50, 4],
          [2, 3],
          [0, 5]
        ]}
      />
    )
    const marks = container.querySelectorAll('.u-primaryColor')
    expect([...marks].map(mark => mark.textContent)).toEqual(['Sales'])
    expect(container.textContent).toBe('Sales invoices')
  })

  it('shows the text of the file as text, not HTML', () => {
    const { container } = render(
      <SuggestionItemSnippet text="<b>bold</b>" ranges={[]} />
    )
    expect(container.querySelector('b')).toBe(null)
    expect(screen.getByText('<b>bold</b>')).toBeInTheDocument()
  })
})
