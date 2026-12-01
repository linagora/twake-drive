import { fireEvent, render, screen } from '@testing-library/react'
import React, { useEffect } from 'react'

import { createMockClient } from 'cozy-client'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import DropzoneDnD from './DropzoneDnD'
import AppLike from 'test/components/AppLike'

import { useRightClick } from '@/components/RightClick/RightClickProvider'
import { uploadFiles } from '@/modules/navigation/duck'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => {
  const mockUseBreakpoints = jest.fn()
  return {
    ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
    __esModule: true,
    default: mockUseBreakpoints,
    useBreakpoints: mockUseBreakpoints
  }
})
jest.mock('@/components/RightClick/RightClickProvider', () => ({
  ...jest.requireActual('@/components/RightClick/RightClickProvider'),
  __esModule: true,
  useRightClick: jest.fn()
}))
jest.mock('@/hooks/useCurrentFolderWriteAccess', () => () => true)
jest.mock('@/modules/drive/AddMenu/AddMenu', () => () => null)
jest.mock('@/modules/navigation/duck', () => ({
  ...jest.requireActual('@/modules/navigation/duck'),
  uploadFiles: jest.fn(() => ({ type: 'UPLOAD' }))
}))

const onMount = jest.fn()
const onOpen = jest.fn()
const folder = { _id: 'folder-1', driveId: 'drive-1' }

const Child = () => {
  useEffect(() => {
    onMount()
  }, [])
  return <div data-testid="child" />
}

const Zone = ({ disabled }) => (
  <DropzoneDnD displayedFolder={folder} disabled={disabled}>
    <Child />
  </DropzoneDnD>
)

const client = createMockClient({})

const Wrapper = ({ children }) => <AppLike client={client}>{children}</AppLike>

const dropFile = () => {
  const file = new File(['content'], 'file.txt')
  const dataTransfer = {
    types: ['Files'],
    files: [file],
    items: [{ kind: 'file', getAsFile: () => file }]
  }
  const child = screen.getByTestId('child')
  fireEvent.dragEnter(child, { dataTransfer })
  fireEvent.dragOver(child, { dataTransfer })
  fireEvent.drop(child, { dataTransfer })
}

describe('DropzoneDnD', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useBreakpoints.mockReturnValue({ isMobile: false, isDesktop: true })
    useRightClick.mockReturnValue({ isOpen: () => false, onOpen })
  })

  it.each([
    ['given', true, false],
    ['taken away', false, true]
  ])(
    'keeps its content mounted when the write access is %s',
    (_, before, after) => {
      const { rerender } = render(<Zone disabled={before} />, {
        wrapper: Wrapper
      })
      const child = screen.getByTestId('child')

      rerender(<Zone disabled={after} />)

      expect(screen.getByTestId('child')).toBe(child)
      expect(onMount).toHaveBeenCalledTimes(1)
    }
  )

  it.each([
    {
      desc: 'accepts a dropped file once the write access is given',
      before: true,
      after: false,
      uploadCount: 1
    },
    {
      desc: 'refuses a dropped file once the write access is taken away',
      before: false,
      after: true,
      uploadCount: 0
    }
  ])('$desc', ({ before, after, uploadCount }) => {
    const { rerender } = render(<Zone disabled={before} />, {
      wrapper: Wrapper
    })

    rerender(<Zone disabled={after} />)
    dropFile()

    expect(uploadFiles).toHaveBeenCalledTimes(uploadCount)
  })

  it.each([
    ['opens the add menu', false, 1],
    ['keeps the add menu closed without write access', true, 0]
  ])('%s on a right click', (_, disabled, openCount) => {
    render(<Zone disabled={disabled} />, { wrapper: Wrapper })

    fireEvent.contextMenu(screen.getByTestId('child'))

    expect(onOpen).toHaveBeenCalledTimes(openCount)
  })
})
