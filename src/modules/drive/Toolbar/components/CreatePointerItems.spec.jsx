import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import CreatePointerItems from './CreatePointerItems'
import AppLike from 'test/components/AppLike'

import { usePointerApps } from '@/modules/externalApps/usePointerApps'

jest.mock('@/modules/externalApps/usePointerApps', () => ({
  usePointerApps: jest.fn()
}))
jest.mock('cozy-ui-plus/dist/AppIcon', () => () => null)

const boards = {
  slug: 'boards',
  name: 'Boards',
  client_url_flag: 'boards.client-url',
  pointers: [
    {
      mime: 'application/vnd.example.board',
      create: '/b/new/?dir_id={dirId}'
    }
  ]
}

const setup = apps => {
  usePointerApps.mockReturnValue({ apps, loaded: true, failed: false })
  render(
    <AppLike client={createMockClient({})}>
      <CreatePointerItems
        displayedFolder={{ _id: 'folder' }}
        isReadOnly={false}
        onClick={jest.fn()}
      />
    </AppLike>
  )
}

describe('CreatePointerItems', () => {
  beforeEach(() => {
    flag.mockImplementation(name =>
      name === 'boards.client-url' ? 'https://boards.example' : false
    )
  })

  afterEach(() => {
    flag.mockImplementation(() => false)
  })

  it('offers to create the documents of the apps that declare pointers', () => {
    setup([boards])

    expect(screen.getByText('Boards')).toBeInTheDocument()
  })

  it('offers nothing when Drive knows no pointer, as with drive.docs-v2.enabled off', () => {
    setup([])

    expect(screen.queryByText('Boards')).toBe(null)
  })
})
