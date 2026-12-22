import { isPromotionClosed, savePromotionClosed } from './closedPromotions'

describe('closedPromotions', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should remember that a promotion was closed', () => {
    expect(isPromotionClosed('desktop_banner')).toBe(false)

    savePromotionClosed('desktop_banner')

    expect(isPromotionClosed('desktop_banner')).toBe(true)
  })

  it('should keep the promotions hidden when localStorage throws', () => {
    const throwError = () => {
      throw new Error('SecurityError')
    }
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(throwError)
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(throwError)

    expect(() => savePromotionClosed('desktop_banner')).not.toThrow()
    expect(isPromotionClosed('desktop_banner')).toBe(true)
  })
})
