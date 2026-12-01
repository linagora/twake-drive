import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import React, { useEffect } from 'react'

import { createMockClient } from 'cozy-client'

import LazyEmbeder from './LazyEmbeder'
import AppLike from 'test/components/AppLike'

let mockIsChunkMissing = true
const mockUseEffect = useEffect

jest.mock('./Embeder', () => {
  if (mockIsChunkMissing) throw new Error('Loading chunk failed')
  const Embeder = ({ onReadyToUse }) => {
    mockUseEffect(() => onReadyToUse(), [onReadyToUse])
    return <div>Embeder</div>
  }
  return { __esModule: true, default: Embeder }
})
jest.mock('cozy-logger', () => ({ error: jest.fn(), warn: jest.fn() }))

describe('LazyEmbeder', () => {
  it('shows an error when the viewer cannot load, and loads it again on demand', async () => {
    const onReadyToUse = jest.fn()

    render(
      <AppLike client={createMockClient({})}>
        <LazyEmbeder onReadyToUse={onReadyToUse} />
      </AppLike>
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong when opening the file.'
    )
    await waitFor(() => expect(onReadyToUse).toHaveBeenCalledTimes(1))

    mockIsChunkMissing = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Embeder')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBe(null)
    // The intent refuses to be ready twice
    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })
})
