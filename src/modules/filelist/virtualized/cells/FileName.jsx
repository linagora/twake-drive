import React from 'react'

import { isDirectory } from 'cozy-client/dist/models/file'
import Filename from 'cozy-ui/transpiled/react/Filename'
import { useBreakpoints } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import styles from '@/styles/filelist.styl'

import { useThumbnailSizeContext } from '@/lib/ThumbnailSizeContext'
import RenameInput from '@/modules/drive/RenameInput'
import { isPendingPointerCopy } from '@/modules/externalApps/pointerApps'
import { useParentFolderPath } from '@/modules/filelist/FileParentFolderContext'
import { getFileNameAndExtension, isInfected } from '@/modules/filelist/helpers'
import FileThumbnail from '@/modules/filelist/icons/FileThumbnail'
import FileNamePath from '@/modules/filelist/virtualized/cells/FileNamePath'

const FileThumbnailComponent = ({ file, isInSyncFromSharing, isMobile }) => {
  const { isBigThumbnail } = useThumbnailSizeContext()

  return (
    <div className="u-pl-half">
      <FileThumbnail
        file={file}
        size={isBigThumbnail ? 96 : 32}
        isInSyncFromSharing={isInSyncFromSharing}
        showSharedBadge={isMobile}
        componentsProps={{
          sharedBadge: {
            className: styles['fil-content-shared-vz']
          }
        }}
      />
    </div>
  )
}

const FileName = ({
  attributes,
  isRenaming,
  withFilePath,
  formattedSize,
  formattedUpdatedAt,
  refreshFolderContent,
  isInSyncFromSharing
}) => {
  const { t } = useI18n()
  const { title, filename, extension } = getFileNameAndExtension(attributes, t)
  const { isMobile } = useBreakpoints()

  const getParentFolderPath = useParentFolderPath()
  const parentFolderPath = getParentFolderPath(attributes)
  const hidePath =
    !isPendingPointerCopy(attributes) &&
    (withFilePath ? !parentFolderPath : isDirectory(attributes) || !isMobile)

  const infected = isInfected(attributes)

  if (isRenaming) {
    return (
      <div className="u-flex">
        <div className="u-mr-half">
          <FileThumbnailComponent
            file={attributes}
            isInSyncFromSharing={isInSyncFromSharing}
            isMobile={isMobile}
          />
        </div>
        <RenameInput
          style={{ display: 'flex' }}
          className="u-flex-items-center"
          file={attributes}
          refreshFolderContent={refreshFolderContent}
        />
      </div>
    )
  }

  return (
    <span
      className="u-w-100"
      title={infected ? t('antivirus.infectedFile') : title}
    >
      <Filename
        icon={
          <FileThumbnailComponent
            file={attributes}
            isInSyncFromSharing={isInSyncFromSharing}
            isMobile={isMobile}
          />
        }
        variant="body1"
        filename={filename}
        extension={extension}
        midEllipsis
        path={
          hidePath ? undefined : (
            <FileNamePath
              attributes={attributes}
              withFilePath={withFilePath}
              formattedSize={formattedSize}
              formattedUpdatedAt={formattedUpdatedAt}
              parentFolderPath={parentFolderPath}
            />
          )
        }
      />
    </span>
  )
}

export default FileName
