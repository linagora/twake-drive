import React, { useMemo, useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

import { Dialog } from 'cozy-ui/transpiled/react/CozyDialogs'
import Typography from 'cozy-ui/transpiled/react/Typography'
import { ForwardOrDownloadButton } from 'cozy-viewer'
import { useI18n } from 'twake-i18n'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import useHead from '@/components/useHead'
import { useCurrentFolderId } from '@/hooks'
import { isDocsWithoutApp } from '@/modules/externalApps/docsWithoutApp'
import { isProtectedPointer } from '@/modules/externalApps/pointerApps'
import { DriveFileViewer } from '@/modules/viewer/DriveFileViewer'
import { useBrowsableFiles } from '@/modules/viewer/usePointerHandOver'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import usePublicFilesQuery from '@/modules/views/Public/usePublicFilesQuery'

const PublicFileViewer = () => {
  const { fileId } = useParams()
  const navigate = useNavigate()
  const { t } = useI18n()
  useHead()

  const [fetchingMore, setFetchingMore] = useState(false)

  const currentFolderId = useCurrentFolderId()

  const filesResult = usePublicFilesQuery(currentFolderId)
  const viewableFiles = filesResult.data.filter(f => f.type !== 'directory')

  const { browsableFiles, currentIndex } = useBrowsableFiles(
    viewableFiles,
    fileId
  )
  const { canWrite: canWritePdf } = usePublicPdfWriteAccess(
    browsableFiles[currentIndex]
  )
  const hasCurrentIndex = useMemo(() => currentIndex != -1, [currentIndex])
  const viewerIndex = useMemo(
    () => (hasCurrentIndex ? currentIndex : 0),
    [hasCurrentIndex, currentIndex]
  )

  useEffect(() => {
    let isMounted = true

    // If we can found the current file but we know there is more file inside the folder
    const fetchMoreIfNecessary = async () => {
      if (fetchingMore) {
        return
      }

      setFetchingMore(true)
      try {
        if (
          (currentIndex === -1 || currentIndex === browsableFiles.length - 1) &&
          filesResult.hasMore &&
          isMounted
        ) {
          await filesResult.fetchMore()
        }
      } finally {
        setFetchingMore(false)
      }
    }

    fetchMoreIfNecessary()

    return () => {
      isMounted = false
    }
  }, [fetchingMore, filesResult, currentIndex, browsableFiles])

  const handleChange = ({ _id }) => {
    navigate(`../${_id}`, {
      relative: 'path'
    })
  }

  const handleClose = () => {
    navigate('..')
  }

  // If we can't find the file, we fallback to the (potentially loading)
  // direct stat made by the viewer
  if (currentIndex === -1) {
    return <FilesViewerLoading />
  }

  // Only reached by URL: the arrows skip the pointers
  const protectedPointer = isProtectedPointer(browsableFiles[viewerIndex])
  if (protectedPointer || isDocsWithoutApp(browsableFiles[viewerIndex], null)) {
    return (
      <Dialog
        open
        title={t('FileOpenerExternal.unavailable')}
        content={
          !protectedPointer && (
            <Typography variant="body1">
              {t('Files.pointer.unavailable')}
            </Typography>
          )
        }
        onClose={handleClose}
      />
    )
  }

  return (
    <DriveFileViewer
      footerActions={<ForwardOrDownloadButton />}
      files={browsableFiles}
      currentIndex={viewerIndex}
      isPublic={true}
      canWritePdf={canWritePdf}
      componentsProps={{
        toolbarProps: {
          hideSummarizeBtn: true
        }
      }}
      onChangeRequest={handleChange}
      onCloseRequest={handleClose}
    />
  )
}

export { PublicFileViewer }
