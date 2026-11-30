import { makeIntentHostHandlers } from './handlers'
import { uploadToDrive } from './upload'

import { lookupReferencedFiles } from '@/modules/services/lookupReferences'

jest.mock('@/modules/services/lookupReferences', () => ({
  lookupReferencedFiles: jest.fn()
}))
jest.mock('./upload', () => ({ uploadToDrive: jest.fn() }))

const client = {}

const findHandler = action =>
  makeIntentHostHandlers({ client, container: null, lang: 'en' }).find(
    handler => handler.action === action
  )

describe('makeIntentHostHandlers', () => {
  it('serves every intent of the manifest but OPEN', () => {
    const handlers = makeIntentHostHandlers({ client, lang: 'en' })
    expect(handlers.map(({ action, type }) => `${action} ${type}`)).toEqual([
      'LOOKUP io.cozy.files',
      'UPLOAD io.cozy.files',
      'PICK io.cozy.files',
      'MOVE io.cozy.files'
    ])
  })

  it('looks up the references without a screen', async () => {
    const data = {
      references: [{ type: 'io.cozy.mails.attachments', id: 'a:e:b' }]
    }
    lookupReferencedFiles.mockResolvedValue({ files: { 'a:e:b': null } })
    const show = jest.fn()

    await expect(findHandler('LOOKUP').handle({ data, show })).resolves.toEqual(
      { files: { 'a:e:b': null } }
    )
    expect(lookupReferencedFiles).toHaveBeenCalledWith(client, data)
    expect(show).not.toHaveBeenCalled()
  })

  it('uploads with the signal and the progress of the request', async () => {
    const data = { folderId: 'io.cozy.apps/mail', files: [], progress: true }
    const signal = new AbortController().signal
    const progress = jest.fn()
    uploadToDrive.mockResolvedValue({ _id: 'file' })

    await expect(
      findHandler('UPLOAD').handle({ data, signal, progress })
    ).resolves.toEqual({ _id: 'file' })
    expect(uploadToDrive).toHaveBeenCalledWith(client, data, signal, progress)
  })
})
