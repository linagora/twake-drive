import { DOUBLE_CLICK_DELAY } from './constants'

import { isUnreadableRecent } from '@/modules/filelist/helpers'

export const handleClick = ({
  event,
  file,
  disabled,
  isRenaming,
  openLink,
  toggle,
  lastClickTime,
  setLastClickTime,
  setSelectedItems,
  onInteractWithFile,
  clearHighlightedItems
}) => {
  // if default behavior is opening a file, it blocks that to force other bahavior
  event.preventDefault()

  if (disabled || isRenaming) return

  clearHighlightedItems?.()

  const currentTime = Date.now()
  const isDoubleClick = currentTime - lastClickTime < DOUBLE_CLICK_DELAY

  if (isUnreadableRecent(file)) {
    if (isDoubleClick) openLink(event)
    setLastClickTime(currentTime)
    return
  }

  if (isDoubleClick) {
    openLink(event)
  } else if (event.ctrlKey || event.metaKey) {
    toggle(event)
  } else {
    // we should not use file.index
    // we should probablt not use index - 1
    // we should use only one func to set things on click, and not 3 setters
    setSelectedItems({ [file._id]: file })
  }

  onInteractWithFile?.(file._id, event)
  setLastClickTime(currentTime)
}

export const makeDesktopHandlers = ({
  file,
  timerId,
  disabled,
  isRenaming,
  openLink,
  toggle,
  selectionModeActive,
  lastClickTime,
  setLastClickTime,
  clearSelection,
  setSelectedItems,
  clearHighlightedItems,
  onInteractWithFile
}) => {
  return {
    // first event triggered on Desktop
    onMouseDown: () => clearTimeout(timerId.current),
    // second event triggered on Desktop
    onMouseUp: () => clearTimeout(timerId.current),
    // third event triggered on Desktop
    onClick: event =>
      handleClick({
        event,
        file,
        disabled,
        isRenaming,
        openLink,
        toggle,
        selectionModeActive,
        lastClickTime,
        setLastClickTime,
        clearSelection,
        setSelectedItems,
        clearHighlightedItems,
        onInteractWithFile
      })
  }
}

export const handlePress = ({
  event,
  file,
  disabled,
  selectionModeActive,
  isLongPress,
  isRenaming,
  openLink,
  toggle,
  clearHighlightedItems
}) => {
  // if default behavior is opening a file, it blocks that to force other bahavior
  event.preventDefault()

  // isLongPress is to prevent executing onPress twice while a longpress
  // can happen if button is released quickly just after startPressTimer execution
  if (disabled || isRenaming) return

  if (isLongPress.current) {
    isLongPress.current = false
    return
  }

  if (!selectionModeActive) {
    openLink(event)
  } else if (!isUnreadableRecent(file)) {
    toggle(event)
  }

  clearHighlightedItems?.()
}

export const makeMobileHandlers = ({
  file,
  timerId,
  disabled,
  selectionModeActive,
  isRenaming,
  isLongPress,
  openLink,
  toggle,
  clearHighlightedItems
}) => {
  // used to determine if it's a longpress
  // i.e. delay onClick
  const startPressTimer = e => {
    if (disabled || isRenaming) return
    e.persist()
    isLongPress.current = false
    timerId.current = setTimeout(() => {
      isLongPress.current = true
      if (!isRenaming && !isUnreadableRecent(file)) {
        toggle(e)
      }
    }, 250)
  }

  const cancelPress = () => {
    clearTimeout(timerId.current)
    isLongPress.current = false
  }

  const startMousePress = event => {
    // Touch devices can synthesize mouse events after touchend. Do not restart
    // the timer after a long touch, otherwise its click would toggle twice.
    if (disabled || isLongPress.current) return
    startPressTimer(event)
  }

  const cancelMousePress = () => clearTimeout(timerId.current)

  return {
    // first event triggered on Mobile when taping an item
    onTouchStart: startPressTimer,
    // second event triggered on Mobile when dragging an item
    onTouchMove: () => clearTimeout(timerId.current),
    onTouchCancel: cancelPress,
    // third event triggered on Mobile when taping an item
    onTouchEnd: () => clearTimeout(timerId.current),
    // A resized desktop window still produces mouse events.
    onMouseDown: startMousePress,
    onMouseMove: cancelMousePress,
    onMouseUp: cancelMousePress,
    onMouseLeave: cancelMousePress,
    // fourth event triggered on Mobile
    onClick: event =>
      handlePress({
        event,
        file,
        disabled,
        selectionModeActive,
        isLongPress,
        isRenaming,
        openLink,
        toggle,
        clearHighlightedItems
      })
  }
}
