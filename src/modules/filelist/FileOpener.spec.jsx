import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'

import FileOpener from './FileOpener'
import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import { useFileLink } from '@/modules/navigation/hooks/useFileLink'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'

jest.mock('cozy-client/dist/models/file', () => ({
  ...jest.requireActual('cozy-client/dist/models/file'),
  shouldBeOpenedByOnlyOffice: jest.fn()
}))

jest.mock('modules/navigation/hooks/useFileLink', () => ({
  useFileLink: jest.fn()
}))

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  useBreakpoints: jest.fn()
}))

jest.mock('@/modules/selection/SelectionProvider', () => ({
  ...jest.requireActual('@/modules/selection/SelectionProvider'),
  useSelectionContext: jest.fn()
}))

describe('FileOpener component', () => {
  const client = createMockClient({})
  const file = generateFile({ i: 1 })

  const setup = ({
    file,
    linkApp = 'drive',
    unavailable = false,
    isDesktop = true,
    isSelectionBarVisible = false,
    toggle = jest.fn(),
    openLink = jest.fn()
  }) => {
    useBreakpoints.mockReturnValue({ isDesktop })
    useSelectionContext.mockReturnValue({
      isSelectionBarVisible,
      setSelectedItems: jest.fn(),
      clearSelection: jest.fn()
    })
    useFileLink.mockReturnValue({
      link: {
        app: linkApp,
        to: '/path/to/file',
        href: 'http://cozy.tools:8080/files/123',
        unavailable
      },
      openLink
    })

    render(
      <AppLike client={client}>
        <FileOpener file={file} toggle={toggle}>
          {file.name}
        </FileOpener>
      </AppLike>
    )
  }

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('renders a Link when link.app is drive', async () => {
    setup({ file, linkApp: 'drive' })
    const linkElement = await screen.findByText(file.name)
    expect(linkElement).toBeInTheDocument()
    expect(linkElement.getAttribute('href')).toBe('#/path/to/file')
  })

  it('renders an anchor when link.app is not drive', async () => {
    setup({ file, linkApp: 'other-app' })
    const anchorElement = await screen.findByText(file.name)
    expect(anchorElement).toBeInTheDocument()
    expect(anchorElement.getAttribute('href')).toBe(
      'http://cozy.tools:8080/files/123'
    )
  })

  it('lets a tap select a shared drive item of the Bin in selection mode on mobile', () => {
    const toggle = jest.fn()
    const trashedDriveFile = { ...file, driveId: 'drive-1', trashed: true }
    setup({
      file: trashedDriveFile,
      isDesktop: false,
      isSelectionBarVisible: true,
      toggle
    })

    fireEvent.click(screen.getByText(trashedDriveFile.name))

    expect(toggle).toHaveBeenCalled()
  })

  it('does not open a shared drive item of the Bin on tap on mobile', () => {
    const openLink = jest.fn()
    const trashedDriveFile = { ...file, driveId: 'drive-1', trashed: true }
    setup({ file: trashedDriveFile, isDesktop: false, openLink })

    fireEvent.click(screen.getByText(trashedDriveFile.name))

    expect(openLink).not.toHaveBeenCalled()
  })

  it('tells the user when the file app is unavailable instead of opening it', async () => {
    const openLink = jest.fn()
    setup({ file, unavailable: true, openLink })

    // A double click opens a file on desktop
    const row = await screen.findByText(file.name)
    fireEvent.click(row)
    fireEvent.click(row)

    expect(
      await screen.findByText(
        'This document opens in Twake Docs, with a Twake Workplace account.'
      )
    ).toBeInTheDocument()
    expect(openLink).not.toHaveBeenCalled()
  })
})
