import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient, useQuery } from 'cozy-client'

import AppLike from 'test/components/AppLike'

import logger from '@/lib/logger'
import { FolderCustomizerModal } from '@/modules/views/Folder/FolderCustomizer'

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useQuery: jest.fn()
}))
jest.mock('@/lib/logger', () => ({ warn: jest.fn(), error: jest.fn() }))
// As a chunk that a deploy has replaced
jest.mock('@/components/IconPicker/index.jsx', () => {
  throw new Error('Loading chunk 42 failed')
})

describe('FolderCustomizerModal without the chunk of its icon picker', () => {
  it('stays, without its icons, and the app with it', async () => {
    useQuery.mockReturnValue({
      fetchStatus: 'loaded',
      data: { _id: 'folder-id', name: 'Photos', metadata: {} }
    })

    render(
      <AppLike client={createMockClient({})}>
        <FolderCustomizerModal folderId="folder-id" onClose={jest.fn()} />
      </AppLike>
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Icons' }))
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
    })

    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument()
    expect(logger.warn).toHaveBeenCalled()
  })
})
