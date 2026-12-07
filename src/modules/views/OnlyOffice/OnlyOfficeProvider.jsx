import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useCallback
} from 'react'
import { useSearchParams } from 'react-router-dom'

import { isQueryLoading, useClient, useQuery } from 'cozy-client'
import { useSharingContext } from 'cozy-sharing'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'

import { useSharedPdfWriteAccess } from '@/modules/shareddrives/useSharedPdfWriteAccess'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import { officeDefaultMode } from '@/modules/views/OnlyOffice/helpers'
import { isPdf } from '@/modules/views/Pdf/helpers'
import {
  buildFileOrFolderByIdQuery,
  buildSharedDriveFileOrFolderByIdQuery
} from '@/queries'

const OnlyOfficeContext = createContext()

const OnlyOfficeProvider = ({
  fileId,
  driveId,
  isPublic,
  isReadOnly,
  isFromSharing,
  username,
  isInSharedFolder,
  isInIntent = false,
  onIntentEnd,
  children
}) => {
  const client = useClient()
  const { isDesktop, isMobile } = useBreakpoints()
  const [searchParam] = useSearchParams()
  const { hasWriteAccess } = useSharingContext()
  const fileQuery = driveId
    ? buildSharedDriveFileOrFolderByIdQuery({ fileId, driveId })
    : buildFileOrFolderByIdQuery(fileId)
  const fileResult = useQuery(fileQuery.definition, fileQuery.options)
  const sharedPdf = !isPublic && !!driveId && isPdf(fileResult.data)
  const access = useSharedPdfWriteAccess({
    fileId,
    driveId,
    enabled: sharedPdf && !isReadOnly
  })
  const publicPdf = isPublic && isPdf(fileResult.data)
  const { canWrite: canWritePublicPdf, pending: publicPdfGrantPending } =
    usePublicPdfWriteAccess(publicPdf ? fileResult.data : null)
  const isPublicPdfGrantPending =
    isPublic && (isQueryLoading(fileResult) || publicPdfGrantPending)
  const canWrite = publicPdf
    ? canWritePublicPdf
    : !isReadOnly &&
      (sharedPdf ? access.canWrite : hasWriteAccess(fileId, driveId))
  const [isEditorReady, setIsEditorReady] = useState(false)
  const [requestedEditorMode, setEditorMode] = useState(() =>
    isPublic && searchParam.get('fromEdit') === 'true'
      ? 'edit'
      : officeDefaultMode(isDesktop, isMobile)
  )
  const editorMode = canWrite ? requestedEditorMode : 'view'

  const [hasFileDiverged, setFileDiverged] = useState(false)
  const [hasFileDeleted, setFileDeleted] = useState(false)
  const [officeKey, setOfficeKey] = useState(null)
  const [isTrashed, setTrashed] = useState(false)
  const [hasBeenEdited, setHasBeenEdited] = useState(editorMode === 'edit')

  const isEditorModeView = editorMode === 'view'

  const handleFileUpdated = useCallback(
    // eslint-disable-next-line react-hooks/preserve-manual-memoization
    data => {
      /**
       * To determine whether a file has diverged between its version on the cozy-stack and its version on the onlyoffice server, we use 2 criteria:
       * - That its content has changed with md5sum
       * - That this modification was not made by the onlyoffice server
       */
      if (
        fileResult?.data?.md5sum !== data.md5sum &&
        data.cozyMetadata.uploadedBy.slug !== 'onlyoffice-server' &&
        hasBeenEdited
      ) {
        setFileDiverged(true)
      }
      if (data.trashed && hasBeenEdited) {
        setFileDeleted(true)
      }
    },
    [fileResult?.data?.md5sum, hasBeenEdited]
  )

  useEffect(() => {
    const realtime = client.plugins.realtime
    realtime.subscribe('updated', 'io.cozy.files', fileId, handleFileUpdated)
    return () => {
      realtime.unsubscribe(
        'updated',
        'io.cozy.files',
        fileId,
        handleFileUpdated
      )
    }
  }, [client, fileId, handleFileUpdated])

  useEffect(() => {
    if (!canWrite) return

    if (
      isEditorModeView ||
      searchParam.get('fromCreate') === 'true' ||
      searchParam.get('fromEdit') === 'true'
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEditorMode('edit')
    }
  }, [searchParam, canWrite, isEditorModeView])

  useEffect(() => {
    if (fileResult.data?.trashed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTrashed(true)
      setEditorMode('view')
    } else {
      setTrashed(false)
    }
  }, [fileResult])

  useEffect(() => {
    if (editorMode === 'edit') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasBeenEdited(true)
    }
  }, [editorMode])

  return (
    <OnlyOfficeContext.Provider
      value={{
        fileId,
        driveId,
        hasFileDiverged,
        setFileDiverged,
        hasFileDeleted,
        setFileDeleted,
        isPublic,
        isReadOnly: !canWrite,
        canWritePublicPdf,
        isPublicPdfGrantPending,
        isFromSharing,
        username,
        isInSharedFolder,
        isInIntent,
        onIntentEnd,
        isEditorReady,
        setIsEditorReady,
        editorMode,
        setEditorMode,
        isEditorModeView,
        setOfficeKey,
        officeKey,
        isTrashed,
        file: fileResult?.data
      }}
    >
      {children}
    </OnlyOfficeContext.Provider>
  )
}

const useOnlyOfficeContext = () => useContext(OnlyOfficeContext)

export { OnlyOfficeContext, OnlyOfficeProvider, useOnlyOfficeContext }
