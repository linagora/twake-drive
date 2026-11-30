import { IntentError } from '@linagora/twake-sdk'

import { makeServiceAdapter } from './IntentHostView'

const makeRequest = () => ({
  id: 7,
  action: 'PICK',
  type: 'io.cozy.files',
  data: { multiple: true },
  caller: { slug: 'mail', origin: 'https://mail.example' },
  show: jest.fn(),
  progress: jest.fn(),
  resize: jest.fn()
})

describe('makeServiceAdapter', () => {
  it('gives the V1 components the request as a V1 service', () => {
    const request = makeRequest()
    const resolve = jest.fn()
    const service = makeServiceAdapter(request, { resolve, reject: jest.fn() })

    expect(service.getData()).toEqual({ multiple: true })
    expect(service.getIntent().attributes).toEqual({
      action: 'PICK',
      type: 'io.cozy.files',
      client: 'https://mail.example'
    })
    service.notifyReadyToUse()
    expect(request.show).toHaveBeenCalled()
    service.sendResult({ loaded: 1 })
    expect(request.progress).toHaveBeenCalledWith({ loaded: 1 })
    service.terminate(['file'])
    expect(resolve).toHaveBeenCalledWith(['file'])
  })

  it('rejects with cancelled when the user closes it', () => {
    const reject = jest.fn()
    makeServiceAdapter(makeRequest(), { resolve: jest.fn(), reject }).cancel()
    expect(reject.mock.calls[0][0]).toBeInstanceOf(IntentError)
    expect(reject.mock.calls[0][0].code).toBe('cancelled')
  })

  it('rejects when the host refuses to show it', () => {
    const request = makeRequest()
    const busy = new IntentError('busy', 'Another intent is on screen')
    request.show.mockImplementation(() => {
      throw busy
    })
    const reject = jest.fn()
    makeServiceAdapter(request, {
      resolve: jest.fn(),
      reject
    }).notifyReadyToUse()
    expect(reject).toHaveBeenCalledWith(busy)
  })
})
