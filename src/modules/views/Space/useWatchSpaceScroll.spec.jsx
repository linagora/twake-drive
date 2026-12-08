import { renderHook } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import { useWatchSpaceScroll } from './useWatchSpaceScroll'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'
import { watchSpaceScroll } from '@/modules/views/Space/SpaceLayout'

jest.mock('@/modules/views/Space/SpaceLayout', () => ({
  watchSpaceScroll: jest.fn()
}))

describe('useWatchSpaceScroll', () => {
  const stopWatching = jest.fn()

  const setup = ({ pathname, element }) =>
    renderHook(({ element }) => useWatchSpaceScroll(element), {
      initialProps: { element },
      wrapper: ({ children }) => (
        <MemoryRouter initialEntries={[pathname]} future={ROUTER_FUTURE_FLAGS}>
          {children}
        </MemoryRouter>
      )
    })

  beforeEach(() => {
    jest.clearAllMocks()
    watchSpaceScroll.mockReturnValue(stopWatching)
  })

  it('watches the list in a space until it goes away', () => {
    const list = document.createElement('div')
    const { rerender } = setup({
      pathname: '/embed/sharings/drive-1/folder-1',
      element: list
    })

    expect(watchSpaceScroll).toHaveBeenCalledWith(list)

    rerender({ element: null })
    expect(stopWatching).toHaveBeenCalled()
  })

  it('does not watch the list outside a space', () => {
    setup({
      pathname: '/shareddrive/drive-1/folder-1',
      element: document.createElement('div')
    })

    expect(watchSpaceScroll).not.toHaveBeenCalled()
  })
})
