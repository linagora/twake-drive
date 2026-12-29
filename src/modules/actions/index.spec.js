import { download } from './index'

describe('download', () => {
  it('should display for a folder', () => {
    const files = [{ type: 'directory' }]
    const dl = download({ client: {}, t: () => {} })
    expect(dl.displayCondition(files)).toBe(true)
  })

  it('should not display for an empty selection', () => {
    const dl = download({ client: {}, t: () => {} })
    expect(dl.displayCondition([])).toBe(false)
  })
})
