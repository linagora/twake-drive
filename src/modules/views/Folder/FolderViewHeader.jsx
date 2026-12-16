import React from 'react'

import Topbar from '@/modules/layout/Topbar'

/**
 * @param {object} props
 * @param {React.ReactNode} [props.children]
 * @param {boolean} [props.hideOnMobile]
 */
const FolderViewHeader = ({ children, hideOnMobile }) => {
  return <Topbar hideOnMobile={hideOnMobile}>{children}</Topbar>
}

export default FolderViewHeader
