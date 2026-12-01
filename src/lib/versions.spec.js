import { destroyFileVersion } from './versions'

const makeFetchError = status =>
  Object.assign(new Error(`${status} error`), { status })

const setup = ({ fetchJSON = jest.fn().mockResolvedValue(null) } = {}) => {
  const client = {
    getStackClient: () => ({ fetchJSON }),
    collection: (doctype, options) => ({
      prefix: options?.driveId
        ? `/sharings/drives/${options.driveId}`
        : '/files'
    })
  }

  return { client, fetchJSON }
}

describe('destroyFileVersion', () => {
  it('deletes the version through the files route of a personal instance', async () => {
    const { client, fetchJSON } = setup()

    await destroyFileVersion({
      client,
      version: { id: 'file-id/2-fa3a3bec' }
    })

    expect(fetchJSON).toHaveBeenCalledWith(
      'DELETE',
      '/files/file-id/2-fa3a3bec'
    )
  })

  it('deletes the version through the shared drive route when a driveId is given', async () => {
    const { client, fetchJSON } = setup()

    await destroyFileVersion({
      client,
      driveId: 'drive-id',
      version: { id: 'file-id/2-fa3a3bec' }
    })

    expect(fetchJSON).toHaveBeenCalledWith(
      'DELETE',
      '/sharings/drives/drive-id/file-id/2-fa3a3bec'
    )
  })

  it('succeeds when the version no longer exists', async () => {
    const { client } = setup({
      fetchJSON: jest.fn().mockRejectedValue(makeFetchError(404))
    })

    await expect(
      destroyFileVersion({ client, version: { id: 'file-id/2-fa3a3bec' } })
    ).resolves.toBe(null)
  })

  it('fails when the stack could not delete the version', async () => {
    const { client } = setup({
      fetchJSON: jest.fn().mockRejectedValue(makeFetchError(500))
    })

    await expect(
      destroyFileVersion({ client, version: { id: 'file-id/2-fa3a3bec' } })
    ).rejects.toThrow('500 error')
  })
})
