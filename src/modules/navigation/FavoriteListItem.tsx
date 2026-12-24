import React, { FC } from 'react'

import { File, FileTypeServer, Folder } from '@linagora/twake-icons'
import {
  splitFilename,
  isDirectory,
  isNote,
  shouldBeOpenedByOnlyOffice
} from 'cozy-client/dist/models/file'
import type { IOCozyFile } from 'cozy-client/types/types'
import { NavIcon, NavLink, NavItem } from 'cozy-ui/transpiled/react/Nav'
import Typography from 'cozy-ui/transpiled/react/Typography'

import { FileLink } from './components/FileLink'

import { useFileLink } from '@/modules/navigation/hooks/useFileLink'
import { isNextcloudShortcut } from '@/modules/nextcloud/helpers'
import {
  isExcalidraw,
  isExcalidrawEnabled
} from '@/modules/views/Excalidraw/helpers'

interface FavoriteListItemProps {
  file: IOCozyFile
  clickState: [string, (value: string | undefined) => void]
}

const makeIcon = (file: IOCozyFile): string | React.ComponentType =>
  isNextcloudShortcut(file) ? FileTypeServer : isDirectory(file) ? Folder : File

const FavoriteListItem: FC<FavoriteListItemProps> = ({
  file,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  clickState: [lastClicked, setLastClicked]
}) => {
  // Files that open in their own top-level route (notes, OnlyOffice, Excalidraw)
  // must not get the in-folder path prefix, or they resolve to a nested route
  // that matches nothing and renders a blank screen.
  const opensInOwnRoute =
    isNote(file) ||
    shouldBeOpenedByOnlyOffice(file) ||
    (isExcalidrawEnabled() && isExcalidraw(file))
  const { link, openLink } = useFileLink(file, {
    forceFolderPath: !opensInOwnRoute
  })
  const { filename } = splitFilename(file)

  const ItemIcon = makeIcon(file)

  return (
    <NavItem key={file._id}>
      <FileLink
        link={link}
        className={NavLink.className}
        onClick={(evt: React.MouseEvent<HTMLAnchorElement>): void => {
          setLastClicked(undefined)
          // The link itself goes nowhere then: openLink tells why, or waits
          if (link.unavailable || link.isPending) openLink(evt)
        }}
      >
        <NavIcon icon={ItemIcon} />
        <Typography
          className="u-fz-small"
          variant="button"
          color="inherit"
          noWrap
        >
          {filename}
        </Typography>
      </FileLink>
    </NavItem>
  )
}

export { FavoriteListItem }
