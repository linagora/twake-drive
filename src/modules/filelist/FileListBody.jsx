import cx from 'classnames'
import React, { useContext, useState } from 'react'

import { TableBody } from 'cozy-ui/transpiled/react/deprecated/Table'

import styles from '@/styles/filelist.styl'

import { FabContext } from '@/lib/FabProvider'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'
import { useWatchSpaceScroll } from '@/modules/views/Space/useWatchSpaceScroll'

/**
 * Renders the body of the file list.
 *
 * @component
 * @param {Object} [props] - The component props.
 * @param {string} [props.className] - The CSS class name for the component.
 * @param {ReactNode} props.children - The child elements to be rendered inside the component.
 * @returns {JSX.Element} The rendered component.
 */
const FileListBody = ({ className, children }) => {
  const { isSelectionBarVisible } = useSelectionContext()
  const { isFabDisplayed } = useContext(FabContext)
  const [element, setElement] = useState(null)
  useWatchSpaceScroll(element)

  return (
    <TableBody
      ref={setElement}
      data-testid="fil-content-body"
      className={cx(className, styles['fil-content-body'], {
        [styles['fil-content-body--selectable']]: isSelectionBarVisible,
        [styles['fil-content-body--withFabActive']]: isFabDisplayed
      })}
    >
      {children}
    </TableBody>
  )
}

export default FileListBody
