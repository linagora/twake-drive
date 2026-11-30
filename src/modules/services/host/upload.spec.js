import { uploadToDrive } from './upload'

import { uploadFilesToDrive } from '@/modules/services/uploadFiles'
import { uploadFileFromUrl } from '@/modules/services/uploadFromUrl'

jest.mock('@/modules/services/uploadFiles', () => ({
  ...jest.requireActual('@/modules/services/uploadFiles'),
  uploadFilesToDrive: jest.fn()
}))
jest.mock('@/modules/services/uploadFromUrl', () => ({
  ...jest.requireActual('@/modules/services/uploadFromUrl'),
  uploadFileFromUrl: jest.fn()
}))

const client = {}
const signal = new AbortController().signal

describe('uploadToDrive', () => {
  it('reports progress only when the caller asks for it', async () => {
    const progress = jest.fn()
    const file = new File(['a'], 'a.txt')
    uploadFilesToDrive.mockResolvedValue([{ _id: 'f' }])

    const withProgress = { files: [file], folderId: 'd', progress: true }
    await uploadToDrive(client, withProgress, signal, progress)
    expect(uploadFilesToDrive).toHaveBeenLastCalledWith(
      client,
      withProgress,
      signal,
      progress
    )

    const withoutProgress = { files: [file], folderId: 'd' }
    await uploadToDrive(client, withoutProgress, signal, progress)
    expect(uploadFilesToDrive).toHaveBeenLastCalledWith(
      client,
      withoutProgress,
      signal,
      null
    )
  })

  it('hides the signed URL of a failed URL upload', async () => {
    const url = 'https://source.example/file?signature=secret'
    uploadFileFromUrl.mockRejectedValue(new Error(`Failed ${url}`))

    const error = await uploadToDrive(
      client,
      { url, folderId: 'd', name: 'f' },
      signal,
      jest.fn()
    ).catch(e => e)
    expect(error.message).toBe('URL upload failed')
  })
})
