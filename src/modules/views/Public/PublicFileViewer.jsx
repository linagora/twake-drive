import React, { useMemo, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import { ForwardOrDownloadButton } from 'cozy-viewer'
import { useI18n } from 'twake-i18n'

import { FilesViewerLoading } from '@/components/FilesViewerLoading'
import useHead from '@/components/useHead'
import { useCurrentFolderId } from '@/hooks'
import { DriveFileViewer } from '@/modules/viewer/DriveFileViewer'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import usePublicFilesQuery from '@/modules/views/Public/usePublicFilesQuery'

const PublicFileViewer = () => {
  const { fileId } = useParams()
  const navigate = useNavigate()
  const { showAlert } = useAlert()
  const { t } = useI18n()
  useHead()

  const [fetchingMore, setFetchingMore] = useState(false)
  const requestedForFileId = useRef(null)

  const currentFolderId = useCurrentFolderId()

  const filesResult = usePublicFilesQuery(currentFolderId)
  const viewableFiles = filesResult.data.filter(f => f.type !== 'directory')

  const currentIndex = useMemo(() => {
    return viewableFiles.findIndex(f => f.id === fileId)
  }, [viewableFiles, fileId])
  const { canWrite: canWritePdf } = usePublicPdfWriteAccess(
    viewableFiles[currentIndex]
  )
  const hasCurrentIndex = useMemo(() => currentIndex != -1, [currentIndex])
  const viewerIndex = useMemo(
    () => (hasCurrentIndex ? currentIndex : 0),
    [hasCurrentIndex, currentIndex]
  )

  // Moving to another file allows a failed next page to be requested again
  useEffect(() => {
    requestedForFileId.current = null
  }, [fileId])

  useEffect(() => {
    let isMounted = true

    // A failed page leaves hasMore true: only the status tells it apart
    const hasNextPageFailed =
      !fetchingMore &&
      requestedForFileId.current === fileId &&
      filesResult.fetchStatus === 'error'

    if (hasNextPageFailed) {
      // The loader has no arrows: nothing would ever request the page again
      if (currentIndex === -1) {
        showAlert({ message: t('error.open_file'), severity: 'error' })
        navigate('..', { replace: true })
      }
      return
    }

    // If we can found the current file but we know there is more file inside the folder
    const fetchMoreIfNecessary = async () => {
      if (fetchingMore) {
        return
      }

      setFetchingMore(true)
      try {
        const currentIndex = viewableFiles.findIndex(f => f.id === fileId)

        if (
          (currentIndex === -1 ||
            currentIndex === filesResult.data.length - 1) &&
          filesResult.hasMore &&
          isMounted
        ) {
          requestedForFileId.current = fileId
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
  }, [
    fetchingMore,
    filesResult,
    fileId,
    viewableFiles,
    currentIndex,
    navigate,
    showAlert,
    t
  ])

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

  return (
    <DriveFileViewer
      footerActions={<ForwardOrDownloadButton />}
      files={viewableFiles}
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
