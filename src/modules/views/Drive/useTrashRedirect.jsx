import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { getFilePath, isInTrashDir } from '@/modules/trash/helpers'

export const useTrashRedirect = displayedFolder => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

  useEffect(() => {
    if (displayedFolder && isInTrashDir(displayedFolder.path)) {
      const filePath = getFilePath(pathname, `/folder/${displayedFolder.id}`)
      navigate({
        pathname: `/trash/${displayedFolder.id}${filePath}`,
        search
      })
    }
  }, [navigate, pathname, search, displayedFolder])
}
