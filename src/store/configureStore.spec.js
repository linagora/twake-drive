import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import configureStore from './configureStore'

const mockLoggedActions = []

jest.mock('cozy-flags')
jest.mock('redux-logger', () => ({
  createLogger: () => () => next => action => {
    mockLoggedActions.push(action.type)
    return next(action)
  }
}))

const setup = () =>
  configureStore({
    client: createMockClient({}),
    t: key => key,
    setStoreToClient: false
  })

describe('configureStore', () => {
  afterEach(() => {
    mockLoggedActions.length = 0
  })

  it('logs the actions once redux-logger is loaded under its flag', async () => {
    flag.mockImplementation(name => name === 'drive.logger')
    const store = setup()

    await new Promise(resolve => setTimeout(resolve))
    store.dispatch({ type: 'TEST_ACTION' })

    expect(mockLoggedActions).toEqual(['TEST_ACTION'])
  })

  it('does not log without its flag', async () => {
    flag.mockReturnValue(false)
    const store = setup()

    await new Promise(resolve => setTimeout(resolve))
    store.dispatch({ type: 'TEST_ACTION' })

    expect(mockLoggedActions).toEqual([])
  })
})
