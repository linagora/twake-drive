import { render, screen } from '@testing-library/react'
import React from 'react'

import SuggestionItemTextHighlighted from './SuggestionItemTextHighlighted'

describe('SuggestionItemTextHighlighted', () => {
  it.each(['NFC', 'NFD'])(
    'should highlight the whole match in a name stored in %s',
    form => {
      render(
        <SuggestionItemTextHighlighted
          text={'fender télécaster.jpg'.normalize(form)}
          query="telecaster"
        />
      )

      expect(screen.getByText('télécaster')).toHaveClass('u-primaryColor')
    }
  )

  it('should highlight the match in a Korean name', () => {
    render(<SuggestionItemTextHighlighted text="한글 문서.pdf" query="문서" />)

    expect(screen.getByText('문서')).toHaveClass('u-primaryColor')
  })
})
