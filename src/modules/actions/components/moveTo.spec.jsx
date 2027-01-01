import { moveTo } from './moveTo'

const makeAction = navigate =>
  moveTo({
    t: key => key,
    canMove: true,
    pathname: '/recent',
    navigate,
    isMobile: false,
    withDriveIdInModalPath: true
  })

describe('moveTo action', () => {
  it('is shown for items of the same drive folder', () => {
    const action = makeAction(jest.fn())

    expect(
      action.displayCondition([
        { id: 'file-1', driveId: 'drive-1', dir_id: 'folder-1' },
        { id: 'file-2', driveId: 'drive-1', dir_id: 'folder-1' }
      ])
    ).toBe(true)
  })

  it('is hidden when the items come from different folders or drives', () => {
    const action = makeAction(jest.fn())

    expect(
      action.displayCondition([
        { id: 'file-1', driveId: 'drive-1', dir_id: 'folder-1' },
        { id: 'file-2', driveId: 'drive-1', dir_id: 'folder-2' }
      ])
    ).toBe(false)
    expect(
      action.displayCondition([
        { id: 'file-1', driveId: 'drive-1', dir_id: 'folder-1' },
        { id: 'file-2', dir_id: 'folder-1' }
      ])
    ).toBe(false)
  })

  it('is shown for local items from different folders', () => {
    const action = makeAction(jest.fn())

    expect(
      action.displayCondition([
        { id: 'file-1', dir_id: 'folder-1' },
        { id: 'file-2', dir_id: 'folder-2' }
      ])
    ).toBe(true)
  })
})
