import { act, render } from '@testing-library/react'
import React from 'react'

import { SharingContext } from 'cozy-sharing'

import {
  LoadedSharingProvider,
  useFetchLoadedSharingContext
} from './LoadedSharingContext'

const setup = initialContext => {
  let fetchLoadedSharingContext
  const Consumer = () => {
    fetchLoadedSharingContext = useFetchLoadedSharingContext()
    return null
  }
  const tree = context => (
    <SharingContext.Provider value={context}>
      <LoadedSharingProvider>
        <Consumer />
      </LoadedSharingProvider>
    </SharingContext.Provider>
  )
  const { rerender } = render(tree(initialContext))
  return {
    fetchLoadedSharingContext: () => fetchLoadedSharingContext(),
    update: context => act(() => rerender(tree(context)))
  }
}

describe('LoadedSharingProvider', () => {
  it('gives the latest sharing context', async () => {
    const { fetchLoadedSharingContext, update } = setup({ allLoaded: true })
    const latest = { allLoaded: true, sharedPaths: ['/Drive'] }
    update(latest)

    await expect(fetchLoadedSharingContext()).resolves.toBe(latest)
  })

  it('waits for the sharings', async () => {
    const onLoaded = jest.fn()
    const { fetchLoadedSharingContext, update } = setup({
      allLoaded: false,
      refresh: async () => {}
    })
    const loading = fetchLoadedSharingContext().then(onLoaded)
    await act(async () => {})
    expect(onLoaded).not.toHaveBeenCalled()

    const loaded = { allLoaded: true, sharedPaths: ['/Drive'] }
    update(loaded)
    await loading
    expect(onLoaded).toHaveBeenCalledWith(loaded)
  })

  describe('when they cannot be loaded again', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    const failingContext = {
      allLoaded: false,
      refresh: async () => {
        throw new Error('offline')
      }
    }

    it('still gives them when the first load ends', async () => {
      const { fetchLoadedSharingContext, update } = setup(failingContext)
      const loading = fetchLoadedSharingContext()
      await act(() => jest.advanceTimersByTimeAsync(4000))

      const loaded = { allLoaded: true, sharedPaths: ['/Drive'] }
      update(loaded)

      await expect(loading).resolves.toBe(loaded)
    })

    it('fails when the first load does not end either', async () => {
      const { fetchLoadedSharingContext } = setup(failingContext)
      const onFailure = jest.fn()
      fetchLoadedSharingContext().catch(onFailure)
      await act(() => jest.advanceTimersByTimeAsync(4000))
      expect(onFailure).not.toHaveBeenCalled()

      await act(() => jest.advanceTimersByTimeAsync(2000))
      expect(onFailure).toHaveBeenCalledWith(new Error('offline'))
    })
  })
})
