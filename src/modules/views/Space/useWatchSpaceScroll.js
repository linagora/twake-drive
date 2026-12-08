import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import { isSpacePath } from '@/modules/routeUtils'
import { watchSpaceScroll } from '@/modules/views/Space/SpaceLayout'

const useWatchSpaceScroll = element => {
  const { pathname } = useLocation()
  const isInSpace = isSpacePath(pathname)

  useEffect(() => {
    if (!isInSpace || element === null) return
    return watchSpaceScroll(element)
  }, [isInSpace, element])
}

// The list's scroll element, as its ref sets it, watched in a space
const useSpaceScrollElement = () => {
  const [element, setElement] = useState(null)
  useWatchSpaceScroll(element)
  return [element, setElement]
}

export { useWatchSpaceScroll, useSpaceScrollElement }
