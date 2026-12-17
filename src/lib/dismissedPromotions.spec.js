import { dismissPromotion, isPromotionDismissed } from './dismissedPromotions'

describe('dismissedPromotions', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('remembers a dismissed promotion', async () => {
    expect(await isPromotionDismissed('desktop_banner')).toBe(false)

    dismissPromotion('desktop_banner')

    expect(await isPromotionDismissed('desktop_banner')).toBe(true)
    expect(await isPromotionDismissed('desktop_small_banner')).toBe(false)
  })

  it('reads the flag localforage kept in IndexedDB', async () => {
    const database = {
      objectStoreNames: { contains: name => name === 'keyvaluepairs' },
      close: jest.fn(),
      transaction: () => ({
        objectStore: () => ({
          get: key => {
            const read = {}
            setTimeout(() => {
              read.result = key === 'desktop_banner' ? true : undefined
              read.onsuccess()
            })
            return read
          }
        })
      })
    }
    global.indexedDB = {
      open: name => {
        expect(name).toBe('localforage')
        const request = { result: database }
        setTimeout(() => request.onsuccess())
        return request
      }
    }

    try {
      expect(await isPromotionDismissed('desktop_banner')).toBe(true)
      expect(await isPromotionDismissed('desktop_small_banner')).toBe(false)
      expect(database.close).toHaveBeenCalled()
    } finally {
      delete global.indexedDB
    }
  })
})
