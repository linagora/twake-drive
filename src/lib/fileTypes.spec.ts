import { isFileType } from './fileTypes'

describe('fileTypes', () => {
  it('rejects values outside the canonical file types', () => {
    expect(isFileType('folder')).toBe(false)
    expect(isFileType(null)).toBe(false)
  })
})
