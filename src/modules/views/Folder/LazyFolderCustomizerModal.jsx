import React, { lazy, Suspense } from 'react'

// The folder customizer holds the icon picker and its index of ~280 icons:
// loaded when a user opens it, not with every screen that offers it.
const FolderCustomizerModal = lazy(() =>
  import(/* webpackChunkName: "folder-customizer" */ './FolderCustomizer').then(
    module => ({ default: module.FolderCustomizerModal })
  )
)

export const LazyFolderCustomizerModal = props => (
  <Suspense fallback={null}>
    <FolderCustomizerModal {...props} />
  </Suspense>
)
