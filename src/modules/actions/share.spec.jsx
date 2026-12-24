import flag from 'cozy-flags'

import { share } from './share'

describe('share action', () => {
  it.each([true, false])(
    'offers sharing a protected pointer, which its app does, whatever the rights on the file (flag %p)',
    enabled => {
      flag.mockImplementation(
        name => name === 'drive.docs-v2.enabled' && enabled
      )
      const action = share({
        allLoaded: true,
        hasWriteAccess: false,
        t: key => key
      })
      const file = {
        _type: 'io.cozy.files',
        mime: 'application/vnd.twake.grist'
      }

      expect(action.displayCondition([{ ...file, pointer: {} }])).toBe(enabled)
      expect(action.displayCondition([file])).toBe(false)
    }
  )

  it('leaves a protected pointer of a shared drive to the shared drive rule, so the Sharings list shows one Share entry', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    const action = share({
      allLoaded: true,
      hasWriteAccess: true,
      shouldHideIfSharedDriveRecipient: true,
      t: key => key
    })
    const pointer = {
      _type: 'io.cozy.files',
      mime: 'application/vnd.twake.grist',
      driveId: 'drive-1',
      pointer: {}
    }

    expect(action.displayCondition([pointer])).toBe(false)
  })

  afterEach(() => flag.mockReset())
  it('preserves search params when opening the share modal', () => {
    const navigate = jest.fn()
    const action = share({
      allLoaded: true,
      hasWriteAccess: true,
      navigate,
      pathname: '/sharings/with-me',
      search: '?f.contact=person%3Aalice%40example.com',
      shouldHideIfSharedDriveRecipient: false,
      t: key => key
    })

    action.action([{ id: 'file-id' }])

    expect(navigate).toHaveBeenCalledWith({
      pathname: '/sharings/with-me/file/file-id/share',
      search: '?f.contact=person%3Aalice%40example.com'
    })
  })

  it('opens the share modal of a shared drive item under its drive', () => {
    const navigate = jest.fn()
    const action = share({
      allLoaded: true,
      hasWriteAccess: true,
      navigate,
      pathname: '/recent',
      t: key => key,
      withDriveIdInModalPath: true
    })

    action.action([{ id: 'file-id', driveId: 'drive-id' }])

    expect(navigate).toHaveBeenCalledWith(
      '/recent/shareddrive/drive-id/file/file-id/share'
    )
  })
})
