import { normalizeSearchText } from './normalizeSearchText'

describe('normalizeSearchText', () => {
  it('should not depend on the locale of the browser', () => {
    // A Turkish browser lowercases "I" to "ı"
    jest
      .spyOn(String.prototype, 'toLocaleLowerCase')
      .mockImplementation(function () {
        return this.toLowerCase().replace(/i/g, 'ı')
      })

    expect(normalizeSearchText('Istanbul')).toBe('istanbul')

    jest.restoreAllMocks()
  })
})
