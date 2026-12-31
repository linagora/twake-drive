import { isItemDraggable } from './helpers'

describe('isItemDraggable', () => {
  it('refuses to drag an item when the view disables drag', () => {
    expect(
      isItemDraggable({
        isDragEnabled: false,
        isSelected: false,
        selectedItems: []
      })
    ).toBe(false)
  })

  it('drags an item when the view enables drag', () => {
    expect(
      isItemDraggable({
        isDragEnabled: true,
        isSelected: false,
        selectedItems: []
      })
    ).toBe(true)
  })
})
