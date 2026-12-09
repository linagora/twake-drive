import { runLookup } from '@/modules/services/runLookup'
import { runUpload } from '@/modules/services/runUpload'

const mockClient = {}
const mockCreateService = jest.fn()

jest.mock('cozy-interapp', () =>
  jest.fn().mockImplementation(() => ({ createService: mockCreateService }))
)
jest.mock('cozy-logger', () => ({ error: jest.fn() }))
jest.mock('@/lib/react-cozy-helpers', () => ({
  getQueryParameter: () => ({ intent: 'intent-id' })
}))
jest.mock('@/targets/intents/client', () => ({
  createIntentClient: () => ({ client: mockClient })
}))
jest.mock('@/modules/services/runUpload', () => ({ runUpload: jest.fn() }))
jest.mock('@/modules/services/runLookup', () => ({ runLookup: jest.fn() }))

const serviceFor = (action, type = 'io.cozy.files') => ({
  getIntent: () => ({ attributes: { action, type } }),
  throw: jest.fn()
})

const boot = async () => {
  jest.isolateModules(() => {
    require('./index')
  })
  await new Promise(resolve => setTimeout(resolve, 0))
}

describe('the page of the background intents', () => {
  afterEach(() => jest.clearAllMocks())

  it.each([
    ['UPLOAD', runUpload],
    ['LOOKUP', runLookup]
  ])('runs %s once the handshake is done', async (action, run) => {
    const service = serviceFor(action)
    mockCreateService.mockResolvedValue(service)

    await boot()

    expect(mockCreateService).toHaveBeenCalledWith('intent-id', window)
    expect(run).toHaveBeenCalledWith(mockClient, service, expect.any(Object))
    expect(service.throw).not.toHaveBeenCalled()
  })

  it('answers an error to an intent it has no service for', async () => {
    const service = serviceFor('OPEN')
    mockCreateService.mockResolvedValue(service)

    await boot()

    expect(runUpload).not.toHaveBeenCalled()
    expect(runLookup).not.toHaveBeenCalled()
    expect(service.throw).toHaveBeenCalledWith(expect.any(Error))
  })
})
