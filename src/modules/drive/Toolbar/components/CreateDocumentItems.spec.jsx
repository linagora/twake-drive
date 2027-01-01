import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { Q, createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import { gristng } from '../../../../../test/dummies/pointerAppManifests'
import CreateDocumentItems from './CreateDocumentItems'
import AppLike from 'test/components/AppLike'

import { ROOT_DIR_ID } from '@/constants/config'

jest.mock('cozy-flags', () => jest.fn())
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  __esModule: true,
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  default: () => ({ isDesktop: true })
}))
jest.mock('cozy-ui-plus/dist/AppIcon', () => () => null)
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  isOfficeEditingEnabled: () => false
}))
jest.mock('./CreateNoteItem', () => () => null)
jest.mock('./CreateDocsItem', () => () => null)
jest.mock('./CreateExcalidrawItem', () => () => null)
jest.mock('./CreateOnlyOfficeItem', () => () => null)

const grist = {
  ...gristng,
  _id: 'gristng',
  _type: 'io.cozy.apps',
  pointers: [
    {
      ...gristng.pointers[0],
      create: '/#/twake-ui/new?dir_id={dirId}'
    }
  ]
}

const setup = enabledFlags => {
  flag.mockImplementation(name => {
    if (name === gristng.client_url_flag) return window.location.origin
    return enabledFlags.includes(name)
  })
  render(
    <AppLike
      client={createMockClient({
        clientOptions: { uri: window.location.origin },
        queries: {
          'io.cozy.apps': {
            doctype: 'io.cozy.apps',
            definition: Q('io.cozy.apps'),
            data: [grist]
          }
        }
      })}
      sharingContextValue={{ allLoaded: true, byDocId: {} }}
    >
      <CreateDocumentItems
        displayedFolder={{ _id: 'dir', type: 'directory', dir_id: ROOT_DIR_ID }}
        onClick={jest.fn()}
      />
    </AppLike>
  )
}

describe('CreateDocumentItems', () => {
  afterEach(() => {
    flag.mockImplementation(() => false)
    window.history.replaceState(null, '', '/')
  })

  it('offers one Grist entry, the one of the manifest, with drive.grist-v2.enabled', () => {
    setup(['drive.grist.enabled', 'drive.grist-v2.enabled'])

    expect(screen.getAllByText('Grist')).toHaveLength(1)
    fireEvent.click(screen.getByText('Grist'))
    expect(window.location.hash).toBe('#/twake-ui/new?dir_id=dir')
  })

  it('offers no Grist entry with only drive.grist.enabled', () => {
    setup(['drive.grist.enabled'])

    expect(screen.queryByText(/Grist/)).toBe(null)
  })
})
