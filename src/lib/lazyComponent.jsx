import React, { Suspense, lazy } from 'react'

/**
 * Makes a component that downloads its module the first time it renders, so
 * the module stays out of the chunks loaded at startup.
 *
 * @param {() => Promise<Record<string, React.ComponentType>>} load - Dynamic import of the module
 * @param {object} [options]
 * @param {string} [options.name] - Export of the module to render, the default export when omitted
 * @param {React.ReactNode} [options.fallback] - Rendered while the module downloads
 * @returns {React.ComponentType}
 */
export const lazyComponent = (
  load,
  { name = 'default', fallback = null } = {}
) => {
  const Component = lazy(async () => ({ default: (await load())[name] }))

  const LazyComponent = props => (
    <Suspense fallback={fallback}>
      <Component {...props} />
    </Suspense>
  )

  return LazyComponent
}
