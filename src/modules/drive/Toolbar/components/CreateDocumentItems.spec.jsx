import { render, screen } from '@testing-library/react'
import React from 'react'

import flag from 'cozy-flags'

import CreateDocumentItems from './CreateDocumentItems'

jest.mock('cozy-flags', () => jest.fn())
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => () => ({
  isDesktop: true
}))
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  isOfficeEditingEnabled: () => false
}))
jest.mock('./CreateNoteItem', () => () => null)
jest.mock('./CreateDocsItem', () => () => null)
jest.mock('./CreateExcalidrawItem', () => () => null)
jest.mock('./CreateOnlyOfficeItem', () => () => null)
jest.mock('./CreatePointerItems', () => () => <span>Pointer apps</span>)
jest.mock('./CreateGristItem', () => () => <span>Grist entry</span>, {
  virtual: true
})

describe('CreateDocumentItems', () => {
  it('offers Grist only through the entries of the manifests', () => {
    flag.mockImplementation(name => name === 'drive.grist.enabled')

    render(<CreateDocumentItems displayedFolder={{ _id: 'dir' }} />)

    expect(screen.getByText('Pointer apps')).toBeInTheDocument()
    expect(screen.queryByText('Grist entry')).toBe(null)
  })
})
