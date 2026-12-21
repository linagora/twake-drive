import cx from 'classnames'
import React, { useCallback, useRef } from 'react'

import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { useI18n } from 'twake-i18n'

import styles from './fileopener.styl'

import { useLongPress } from '@/hooks/useOnLongPress'
import { isProtectedDocsPointer } from '@/modules/externalApps/pointerApps'
import { isTrashedDriveItem } from '@/modules/filelist/helpers'
import { FileLink } from '@/modules/navigation/components/FileLink'
import { useFileLink } from '@/modules/navigation/hooks/useFileLink'

const FileOpener = ({
  file,
  toggle,
  disabled,
  isRenaming,
  onInteractWithFile,
  fillHeight,
  children
}) => {
  const rowRef = useRef()
  const { link, openLink } = useFileLink(file, {
    fromFileList: true,
    fromFolderRow: true
  })
  const { showAlert } = useAlert()
  const { t } = useI18n()
  const showGenericUnavailability =
    isProtectedDocsPointer(file) || link.isPointerAmbiguous
  const open = useCallback(
    evt => {
      if (link.unavailable) {
        showAlert({
          message: t(
            showGenericUnavailability
              ? 'FileOpenerExternal.unavailable'
              : 'Files.pointer.unavailable'
          ),
          severity: 'secondary'
        })
      } else {
        openLink(evt)
      }
    },
    [link.unavailable, openLink, showGenericUnavailability, showAlert, t]
  )
  const isTrashedInDrive = isTrashedDriveItem(file)
  const handlers = useLongPress({
    file,
    disabled,
    isRenaming,
    openLink: isTrashedInDrive ? () => {} : open,
    toggle,
    onInteractWithFile
  })

  if (isRenaming) {
    return children
  }

  if (isTrashedInDrive) {
    return (
      <div
        className={cx(styles['file-opener'], {
          [styles['file-opener--fill-height']]: fillHeight
        })}
        {...handlers}
      >
        {children}
      </div>
    )
  }

  return (
    <FileLink
      ref={rowRef}
      link={link}
      className={cx(styles['file-opener'], styles['file-opener__a'], {
        [styles['file-opener--fill-height']]: fillHeight
      })}
      {...handlers}
    >
      {children}
    </FileLink>
  )
}

export default FileOpener
