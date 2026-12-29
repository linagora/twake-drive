import { render, screen } from '@testing-library/react'
import React from 'react'

import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { PickerView } from './PickerView'

jest.mock('twake-i18n')
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  useBreakpoints: jest.fn()
}))
jest.mock('@/modules/filelist/icons/FileThumbnail', () => () => (
  <div data-testid="file-thumbnail">Thumbnail</div>
))

const mockItems = [
  { _id: 'item-1', name: 'File 1.pdf', type: 'file' },
  { _id: 'item-2', name: 'File 2.png', type: 'file' }
]

const mockBreadcrumbPath = [
  { id: 'root-id', name: 'My Drive' },
  { id: 'subfolder-id', name: 'Subfolder' }
]

function setup({
  items = mockItems,
  fetchStatus = 'loaded',
  error = null,
  isSectionChanging = false,
  onSectionReady = jest.fn(),
  onBreadcrumbClick = jest.fn(),
  emptyMessage,
  beforeItems
} = {}) {
  useBreakpoints.mockReturnValue({ isMobile: false })
  useI18n.mockReturnValue({ t: key => key, f: val => String(val) })

  const result = render(
    <PickerView
      items={items}
      breadcrumbPath={mockBreadcrumbPath}
      onBreadcrumbClick={onBreadcrumbClick}
      fetchStatus={fetchStatus}
      error={error}
      isSectionChanging={isSectionChanging}
      onSectionReady={onSectionReady}
      emptyMessage={emptyMessage}
      beforeItems={beforeItems}
    />
  )

  return { ...result, onSectionReady, onBreadcrumbClick }
}

describe('PickerView', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useBreakpoints.mockReturnValue({ isMobile: false })
    useI18n.mockReturnValue({ t: key => key, f: val => String(val) })
  })

  it('renders custom empty message when provided', () => {
    setup({
      items: [],
      emptyMessage: <div data-testid="custom-empty">Custom empty message</div>
    })

    expect(screen.getByTestId('custom-empty')).toBeInTheDocument()
  })

  it('renders loading skeleton when fetchStatus is loading', () => {
    setup({ fetchStatus: 'loading' })

    expect(screen.getByTestId('file-picker-loading')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBe(null)
  })

  it('renders source error when fetchStatus is failed', () => {
    setup({
      fetchStatus: 'failed',
      beforeItems: <div data-testid="before-items">Create folder</div>
    })

    expect(screen.getByTestId('file-picker-source-error')).toHaveTextContent(
      'error.open_folder'
    )
    expect(screen.getByTestId('before-items')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBe(null)
  })
})
