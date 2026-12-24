import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import CozyClient from 'cozy-client'
import type { IOCozyFile } from 'cozy-client/types/types'
import flag from 'cozy-flags'

import { docsng } from '../../../test/dummies/pointerAppManifests'
import { FavoriteListItem } from './FavoriteListItem'
// @ts-expect-error Component is not typed
import AppLike from 'test/components/AppLike'

import { usePointerApps } from '@/modules/externalApps/usePointerApps'

jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: jest.fn()
}))

// Review of linagora/twake-drive#4752: a favourite that cannot open says why,
// as a row of the file list does
describe('FavoriteListItem on a document it cannot open', () => {
  const docs = {
    _id: 'docs',
    _type: 'io.cozy.files',
    type: 'file',
    name: 'Plan.docs-note',
    dir_id: 'folder-id',
    mime: docsng.pointers[0].mime,
    metadata: { externalId: '20288689-db7a-4f26-80ae-9362779a4d5f' }
  } as unknown as IOCozyFile
  const client = new CozyClient({ uri: 'http://cozy.localhost:8080' })
  const usePointerAppsMock = jest.mocked(usePointerApps)
  const flagMock = jest.mocked(flag)

  const Item = ({ file }: { file: IOCozyFile }): JSX.Element => (
    <AppLike client={client}>
      <FavoriteListItem file={file} clickState={['', jest.fn()]} />
    </AppLike>
  )

  beforeEach(() => {
    // AppLike reaches for the stack settings, which jsdom cannot fetch
    jest.spyOn(console, 'log').mockImplementation(() => {})
    window.location.hash = '#/folder/folder-id'
    flagMock.mockImplementation(
      (name: string) => name === 'drive.docs-v2.enabled'
    )
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
  })

  afterEach(() => {
    flagMock.mockImplementation(() => false)
  })

  it('tells that a protected pointer is not available', async () => {
    render(<Item file={{ ...docs, pointer: {} } as IOCozyFile} />)

    fireEvent.click(screen.getByRole('link'))

    expect(
      await screen.findByText('This file is not available')
    ).toBeInTheDocument()
    expect(window.location.hash).toBe('#/folder/folder-id')
  })

  it('waits for the catalogue before telling where a document opens', async () => {
    const message =
      'This document opens in Twake Docs, with a Twake Workplace account.'
    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: false,
      failed: false
    })
    const { rerender } = render(<Item file={docs} />)

    fireEvent.click(screen.getByRole('link'))
    expect(screen.queryByText(message)).toBe(null)
    expect(window.location.hash).toBe('#/folder/folder-id')

    usePointerAppsMock.mockReturnValue({
      apps: [],
      loaded: true,
      failed: false
    })
    rerender(<Item file={{ ...docs }} />)

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})
