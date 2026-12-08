import { useEffect } from 'react'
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

export { useWatchSpaceScroll }
