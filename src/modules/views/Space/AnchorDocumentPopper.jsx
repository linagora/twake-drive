import React from 'react'

import Popper from 'cozy-ui/transpiled/react/Popper'

const AnchorDocumentPopper = props => (
  <Popper {...props} container={props.anchorEl?.ownerDocument?.body} />
)

export default AnchorDocumentPopper
