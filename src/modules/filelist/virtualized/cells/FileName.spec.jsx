import { render, screen } from '@testing-library/react'
import React from 'react'

import flag from 'cozy-flags'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'

import FileName from './FileName'

jest.mock('cozy-flags', () => jest.fn())
jest.mock('twake-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/folder/folder-id' }),
  Link: ({ children }) => <a>{children}</a>
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  useBreakpoints: jest.fn()
}))
jest.mock('@/modules/filelist/FileParentFolderContext', () => ({
  useParentFolderPath: () => () => '/Projects'
}))
jest.mock('@/lib/ThumbnailSizeContext', () => ({
  useThumbnailSizeContext: () => ({ isBigThumbnail: false })
}))
jest.mock('@/modules/filelist/icons/FileThumbnail', () => () => null)
jest.mock('@/modules/drive/RenameInput', () => () => null)

const file = {
  _id: 'copy',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Plan.docs-note',
  dir_id: 'folder-id',
  pointer: { externalId: 'source', copyOf: 'source' }
}

describe('FileName of a virtualized row', () => {
  beforeEach(() => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
  })

  it.each([
    ['desktop', false, false],
    ['desktop with paths', false, true],
    ['mobile', true, false]
  ])('says a copy is in progress on %s', (_, isMobile, withFilePath) => {
    useBreakpoints.mockReturnValue({ isMobile })

    render(<FileName attributes={file} withFilePath={withFilePath} />)

    expect(screen.getByTestId('fil-file-copying')).toHaveTextContent(
      'Files.pointer.copying'
    )
  })

  it('says nothing of a pointer with its own document', () => {
    useBreakpoints.mockReturnValue({ isMobile: true })

    render(
      <FileName
        attributes={{ ...file, pointer: { externalId: 'own' } }}
        formattedSize="1 kB"
      />
    )

    expect(screen.queryByTestId('fil-file-copying')).not.toBeInTheDocument()
  })
})
