import PropTypes from 'prop-types'
import React from 'react'

import { Icon } from '@linagora/twake-icons'
import { isDirectory } from 'cozy-client/dist/models/file'
import AppIcon from 'cozy-ui-plus/dist/AppIcon'

import getMimeTypeIcon from '@/lib/getMimeTypeIcon'
import { findAppFolderIcon, findManifestAppFolder } from '@/lib/magicFolders'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import { CustomizedIcon } from '@/modules/views/Folder/CustomizedIcon'

// Reads the catalogue only for a folder an app references
const FolderIcon = ({ file, size }) => {
  const { apps } = usePointerApps({ isUnfiltered: true })
  const app = findManifestAppFolder(file, apps)
  const isAppFolder = app !== null
  return isAppFolder ? (
    <CustomizedIcon
      appIcon={<AppIcon app={app} className="u-w-1 u-h-1" />}
      size={size}
    />
  ) : (
    <Icon icon={getMimeTypeIcon(true, file.name, file.mime)} size={size} />
  )
}

const FileIconMime = ({ file, size = 32 }) => {
  const isDir = isDirectory(file)
  const appFolderIcon = isDir ? findAppFolderIcon(file) : null
  const hasAppFolderIcon = appFolderIcon !== null

  if (
    isDir &&
    (file.metadata?.decorations?.color || file.metadata?.decorations?.icon)
  ) {
    return (
      <CustomizedIcon
        selectedColor={file.metadata.decorations.color}
        selectedIcon={file.metadata.decorations.icon}
        selectedIconColor={file.metadata.decorations.icon_color}
        size={size}
      />
    )
  } else if (hasAppFolderIcon) {
    return (
      <CustomizedIcon
        selectedIcon={appFolderIcon}
        selectedIconColor="var(--primaryContrastTextColor)"
        size={size}
      />
    )
  } else if (
    isDir &&
    file.referenced_by?.some(reference => reference.type === 'io.cozy.apps')
  ) {
    return <FolderIcon file={file} size={size} />
  } else {
    return (
      <Icon icon={getMimeTypeIcon(isDir, file.name, file.mime)} size={size} />
    )
  }
}

FileIconMime.propTypes = {
  file: PropTypes.shape({
    type: PropTypes.string,
    mime: PropTypes.string,
    name: PropTypes.string
  }).isRequired,
  size: PropTypes.number
}

export default FileIconMime
