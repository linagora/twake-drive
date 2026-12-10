'use strict'

import '@testing-library/jest-dom'
import { render, fireEvent, screen, act, waitFor } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'

import FilenameInput from './FilenameInput'
import AppLike from 'test/components/AppLike'

jest.mock('@/modules/filelist/getCaretPositionFromPoint', () => ({
  getCaretPositionFromPoint: () => 3
}))

describe('FilenameInput', () => {
  const client = createMockClient({
    clientOptions: {
      uri: 'http://cozy.localhost:8080/'
    }
  })

  const setup = ({
    name = '',
    file = null,
    onSubmit = jest.fn(),
    onAbort = jest.fn(),
    onChange = jest.fn()
  } = {}) => {
    const root = render(
      <AppLike client={client}>
        <FilenameInput
          name={name}
          file={file}
          onSubmit={onSubmit}
          onAbort={onAbort}
          onChange={onChange}
        />
      </AppLike>
    )
    return { root, onSubmit, onAbort, onChange }
  }

  describe('handleKeyDown behavior', () => {
    it('should call submit when ENTER_KEY is pressed with non-empty value', async () => {
      const { onSubmit } = setup()
      const input = screen.getByRole('textbox')

      // Type some text
      await act(async () => {
        fireEvent.change(input, { target: { value: 'test-file' } })
        fireEvent.keyDown(input, { keyCode: 13 })
      })

      expect(onSubmit).toHaveBeenCalledWith('test-file')
    })

    it('should call abort with accidental=true when ENTER_KEY is pressed with empty value', async () => {
      const { onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Press Enter with empty value
      await act(async () => {
        fireEvent.keyDown(input, { keyCode: 13 })
      })

      expect(onAbort).toHaveBeenCalledWith(true)
    })

    it('should call abort when ESC_KEY is pressed', async () => {
      const { onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Press Escape
      await act(async () => {
        fireEvent.keyDown(input, { keyCode: 27 })
      })

      expect(onAbort).toHaveBeenCalled()
    })
  })

  describe('handleBlur behavior', () => {
    it('should call submit when blurred with non-empty value', async () => {
      const { onSubmit } = setup()
      const input = screen.getByRole('textbox')

      // Type some text and blur
      await act(async () => {
        fireEvent.change(input, { target: { value: 'test-file' } })
        fireEvent.blur(input)
      })

      expect(onSubmit).toHaveBeenCalledWith('test-file')
    })

    it('should call abort when blurred with empty value', async () => {
      const { onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Blur with empty value
      await act(async () => {
        fireEvent.blur(input)
      })

      expect(onAbort).toHaveBeenCalled()
    })
  })

  describe('handleChange behavior', () => {
    it('should update state and call onChange when input changes', async () => {
      const { onChange } = setup()
      const input = screen.getByRole('textbox')

      await act(async () => {
        fireEvent.change(input, { target: { value: 'new-value' } })
      })

      expect(onChange).toHaveBeenCalledWith('new-value')
      expect(input.value).toBe('new-value')
    })
  })

  describe('race condition fix verification', () => {
    it('should not show unwanted notification for empty filename on ENTER_KEY', async () => {
      const { onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Simulate pressing Enter with empty value
      await act(async () => {
        fireEvent.keyDown(input, { keyCode: 13 })
      })

      // Should call abort with accidental=true, not show unwanted notification
      expect(onAbort).toHaveBeenCalledWith(true)
      expect(onAbort).toHaveBeenCalledTimes(1)
    })

    it('should handle blur correctly without race condition', async () => {
      const { onSubmit, onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Type some text and blur
      await act(async () => {
        fireEvent.change(input, { target: { value: 'valid-file' } })
        fireEvent.blur(input)
      })

      // Should submit without any race condition issues
      expect(onSubmit).toHaveBeenCalledWith('valid-file')
      expect(onAbort).not.toHaveBeenCalled()
    })
  })

  describe('error behavior', () => {
    it('keeps focus and clears the error when the value changes', async () => {
      const onSubmit = jest.fn().mockRejectedValue(new Error('failed'))
      setup({ onSubmit })
      const input = screen.getByRole('textbox')

      fireEvent.change(input, { target: { value: 'broken' } })
      fireEvent.keyDown(input, { keyCode: 13 })

      await waitFor(() => expect(input).toHaveFocus())
      expect(input).toHaveAttribute('aria-invalid', 'true')

      fireEvent.change(input, { target: { value: 'fixed' } })
      expect(input).not.toHaveAttribute('aria-invalid')
    })
  })

  describe('mouse selection', () => {
    const renderWithSelection = () => {
      setup({ name: 'document.pdf' })
      const input = screen.getByRole('textbox')
      input.setSelectionRange(2, 6)
      return input
    }

    it('keeps the text selected by dragging', () => {
      const input = renderWithSelection()
      fireEvent.mouseDown(input, { clientX: 10, clientY: 5 })
      fireEvent.mouseUp(input, { clientX: 40, clientY: 5, detail: 1 })
      expect([input.selectionStart, input.selectionEnd]).toEqual([2, 6])
    })

    it('keeps the word selected by a double click', () => {
      const input = renderWithSelection()
      fireEvent.mouseDown(input, { clientX: 10, clientY: 5 })
      fireEvent.mouseUp(input, { clientX: 10, clientY: 5, detail: 2 })
      expect([input.selectionStart, input.selectionEnd]).toEqual([2, 6])
    })

    it('moves the caret on a plain click', () => {
      const input = renderWithSelection()
      fireEvent.mouseDown(input, { clientX: 10, clientY: 5 })
      fireEvent.mouseUp(input, { clientX: 10, clientY: 5, detail: 1 })
      expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3])
    })
  })

  describe('edge cases', () => {
    it('should handle whitespace-only value as non-empty', async () => {
      const { onSubmit } = setup()
      const input = screen.getByRole('textbox')

      // Type whitespace and press Enter
      await act(async () => {
        fireEvent.change(input, { target: { value: '   ' } })
        fireEvent.keyDown(input, { keyCode: 13 })
      })

      // Whitespace is considered non-empty by the component
      expect(onSubmit).toHaveBeenCalledWith('   ')
    })
    it('should handle Enter followed by blur correctly', async () => {
      const { onSubmit, onAbort } = setup()
      const input = screen.getByRole('textbox')

      // Type a value and press Enter
      await act(async () => {
        fireEvent.change(input, { target: { value: 'test-file' } })
        fireEvent.keyDown(input, { keyCode: 13 })
        fireEvent.blur(input)
      })

      // Should only submit once, not twice
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(onSubmit).toHaveBeenCalledWith('test-file')
      expect(onAbort).not.toHaveBeenCalled()
    })
  })
})
