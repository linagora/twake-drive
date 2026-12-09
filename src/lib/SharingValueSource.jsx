import PropTypes from 'prop-types'
import React, { useEffect } from 'react'

import SharingProvider, { useSharingContext } from 'cozy-sharing'

const Publish = ({ onValue }) => {
  const value = useSharingContext()
  useEffect(() => onValue(value), [value, onValue])
  return null
}

Publish.propTypes = { onValue: PropTypes.func.isRequired }

/**
 * cozy-sharing's SharingProvider without children: it gives its value to
 * DeferredSharingProvider each time it changes. Memoized: SharingProvider
 * makes a new value at each render, so a render caused by the value it gave
 * would give another.
 */
const SharingValueSource = React.memo(function SharingValueSource({
  onValue,
  ...props
}) {
  return (
    <SharingProvider {...props}>
      <Publish onValue={onValue} />
    </SharingProvider>
  )
})

SharingValueSource.propTypes = { onValue: PropTypes.func.isRequired }

export default SharingValueSource
