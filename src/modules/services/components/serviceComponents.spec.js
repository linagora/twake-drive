import {
  loadServiceComponent,
  provideServiceComponent
} from './serviceComponents'

jest.mock('./Lookup', () => ({ __esModule: true, default: 'Lookup' }))

const intentOf = action => ({
  attributes: { action, type: 'io.cozy.files' }
})

describe('loadServiceComponent', () => {
  it('loads the component of the action', async () => {
    expect(await loadServiceComponent(intentOf('LOOKUP'))).toBe('Lookup')
  })

  it('gives the component the page provides, without loading one', async () => {
    const Provided = () => null
    provideServiceComponent('MOVE', Provided)
    expect(await loadServiceComponent(intentOf('MOVE'))).toBe(Provided)
  })

  it('has no component for another doctype or an unknown action', async () => {
    expect(
      await loadServiceComponent({
        attributes: { action: 'OPEN', type: 'io.cozy.suggestions' }
      })
    ).toBe(null)
    expect(await loadServiceComponent(intentOf('SHARE'))).toBe(null)
  })
})
