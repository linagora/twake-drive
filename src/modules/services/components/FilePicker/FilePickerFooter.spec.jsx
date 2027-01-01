import { fireEvent, render } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'

import FilePickerFooter from './FilePickerFooter'
import { filePickerLinkModes } from './constants'
import AppLike from 'test/components/AppLike'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  useBreakpoints: jest.fn()
}))

beforeEach(() => {
  useBreakpoints.mockReturnValue({ isMobile: false })
})

it('shows the attachment action as busy while confirming', () => {
  const client = createMockClient({})

  const { getByTestId } = render(
    <AppLike client={client}>
      <FilePickerFooter
        onConfirm={jest.fn()}
        onClearSelection={jest.fn()}
        downloadLinkState={{ disabled: false, reasonKey: null }}
        downloadLinkAction={{ label: 'Add as attachment' }}
        busyLinkMode={filePickerLinkModes.TEMPORARY_DOWNLOAD_LINK}
      />
    </AppLike>
  )

  const button = getByTestId('temporary-download-link-btn')
  expect(button).toBeDisabled()
  expect(button.querySelector('.twake-icon--spin')).toBeInTheDocument()
})

it.each([
  ['three actions with a selection', true, [{}], 'Add as link'],
  ['three actions without a selection', true, [], 'Add as link'],
  ['two actions with a selection', false, [{}], 'Add as link'],
  ['a long custom label', true, [{}], 'VeryLongCustomPublicLinkActionLabel']
])(
  'allows mobile actions to wrap with %s',
  (_, hasDocuments, selectedItems, label) => {
    useBreakpoints.mockReturnValue({ isMobile: true })
    const onConfirm = jest.fn()
    const onClearSelection = jest.fn()
    const { getByRole, getByTestId, queryByTestId } = render(
      <AppLike client={createMockClient({})}>
        <FilePickerFooter
          onConfirm={onConfirm}
          onClearSelection={onClearSelection}
          selectedItems={selectedItems}
          documentsAction={hasDocuments ? { label: 'Select' } : null}
          documentsState={{ disabled: false }}
          downloadLinkAction={{ label: 'Add as attachment' }}
          downloadLinkState={{ disabled: false }}
          publicLinkAction={{ label }}
          publicLinkState={{ disabled: false }}
        />
      </AppLike>
    )

    const publicLinkButton = getByRole('button', { name: label })
    expect(publicLinkButton.parentElement).toHaveStyle({
      flexWrap: 'wrap',
      minWidth: '0',
      gap: '8px'
    })
    for (const [testId, mode] of [
      ['documents-btn', filePickerLinkModes.DOCUMENTS],
      [
        'temporary-download-link-btn',
        filePickerLinkModes.TEMPORARY_DOWNLOAD_LINK
      ],
      ['public-link-btn', filePickerLinkModes.PUBLIC_LINK]
    ]) {
      if (testId === 'documents-btn' && !hasDocuments) continue
      const button = getByTestId(testId)
      expect(button).toHaveStyle({ maxWidth: '100%', overflowWrap: 'anywhere' })
      expect(button).not.toHaveClass('u-ml-1')
      fireEvent.click(button)
      expect(onConfirm).toHaveBeenLastCalledWith(mode)
    }

    if (selectedItems.length > 0) {
      expect(getByTestId('file-picker-selected-count')).toHaveTextContent('1')
      fireEvent.click(getByRole('button', { name: 'Clear Selection' }))
      expect(onClearSelection).toHaveBeenCalledTimes(1)
    } else {
      expect(queryByTestId('file-picker-selected-count')).toBe(null)
    }
  }
)

it('keeps desktop actions in a single row', () => {
  const { getByTestId } = render(
    <AppLike client={createMockClient({})}>
      <FilePickerFooter
        onConfirm={jest.fn()}
        onClearSelection={jest.fn()}
        selectedItems={[{}]}
        documentsAction={{ label: 'Select' }}
        downloadLinkAction={{ label: 'Add as attachment' }}
        publicLinkAction={{ label: 'Add as link' }}
      />
    </AppLike>
  )

  const button = getByTestId('public-link-btn')
  const actions = button.parentElement.parentElement
  expect(actions).toHaveClass('u-flex', 'u-flex-items-center')
  expect(actions).not.toHaveStyle({ flexWrap: 'wrap' })
  expect(button).not.toHaveStyle({ maxWidth: '100%' })
  expect(button.parentElement).toHaveClass('u-ml-1')
})
