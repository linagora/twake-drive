import { render } from '@testing-library/react'
import React from 'react'

import InsideRegularFolder from './InsideRegularFolder'

jest.mock('hooks')

describe('InsideRegularFolder', () => {
  it('should return null when insideRegularFolder undefined', () => {
    const { container } = render(
      <InsideRegularFolder>
        <div />
      </InsideRegularFolder>
    )

    expect(container).toBeEmptyDOMElement()
  })
})
