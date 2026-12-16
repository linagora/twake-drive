import { cleanup, render, within } from '@testing-library/react'
import React from 'react'

import Autocomplete from 'cozy-ui/transpiled/react/Autocomplete'
import Dialog, { DialogContent } from 'cozy-ui/transpiled/react/Dialog'
import { ThemeProvider, createTheme } from 'cozy-ui/transpiled/react/styles'

import { makeOverlayTheme } from './makeOverlayTheme'

jest.mock('cozy-ui/transpiled/react/providers/CozyTheme', () => ({
  useCozyTheme: () => ({ type: 'light', variant: 'normal' })
}))

describe('makeOverlayTheme', () => {
  let frame

  beforeEach(() => {
    frame = document.createElement('iframe')
    document.body.appendChild(frame)
  })

  afterEach(() => {
    cleanup()
    frame.remove()
  })

  const setup = () => {
    const overlayBody = frame.contentDocument.body
    render(
      <ThemeProvider theme={createTheme()}>
        <ThemeProvider theme={makeOverlayTheme({ getBody: () => overlayBody })}>
          <Dialog open>
            <DialogContent>
              <Autocomplete
                open
                options={['Alice']}
                renderInput={params => (
                  <div ref={params.InputProps.ref}>
                    <input {...params.inputProps} />
                  </div>
                )}
              />
            </DialogContent>
          </Dialog>
        </ThemeProvider>
      </ThemeProvider>
    )
    return overlayBody
  }

  it('shows the suggestions of a field in the document of its dialog', async () => {
    const overlayBody = setup()

    expect(within(overlayBody).getByRole('textbox')).toBeInTheDocument()
    // Popper positions the list in a promise: wait for it, outside of act
    expect(await within(overlayBody).findByText('Alice')).toBeInTheDocument()
    expect(within(document.body).queryByText('Alice')).toBe(null)
  })
})
