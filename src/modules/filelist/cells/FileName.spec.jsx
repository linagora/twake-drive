import { render, screen } from '@testing-library/react'
import React from 'react'

import flag from 'cozy-flags'

import FileName from './FileName'

jest.mock('cozy-flags', () => jest.fn())
jest.mock('twake-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/folder/folder-id' }),
  Link: ({ children, className }) => <a className={className}>{children}</a>
}))
jest.mock('@/lib/ViewSwitcherContext', () => ({
  useViewSwitcherContext: () => ({ viewType: 'grid' })
}))
jest.mock('@/modules/filelist/FileParentFolderContext', () => ({
  useParentFolderPath: () => () => '/Projects'
}))
jest.mock('@/modules/drive/RenameInput', () => () => null)

const file = {
  _id: 'copy',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Plan.docs-note',
  dir_id: 'folder-id',
  pointer: { externalId: 'source', copyOf: 'source' }
}

describe('FileName of a row or a card', () => {
  beforeEach(() => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
  })

  it.each([false, true])(
    'says a copy is in progress, with paths: %s',
    withFilePath => {
      const { container } = render(
        <FileName attributes={file} withFilePath={withFilePath} />
      )

      expect(screen.getByTestId('fil-file-copying')).toHaveTextContent(
        'Files.pointer.copying'
      )
      expect(container.querySelector('.fil-file-path')).toBe(null)
      expect(container.querySelector('.fil-file-infos')).toBe(null)
    }
  )

  it('says nothing of a pointer with its own document', () => {
    render(
      <FileName attributes={{ ...file, pointer: { externalId: 'own' } }} />
    )

    expect(screen.queryByTestId('fil-file-copying')).not.toBeInTheDocument()
  })
})
