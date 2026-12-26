import { useCallback, useContext, useEffect, useState } from 'react'
import {
  useLocation,
  useResolvedPath,
  useNavigate,
  matchPath
} from 'react-router-dom'
import type { Path } from 'react-router-dom'

import { useClient, generateWebLink } from 'cozy-client'
import flag from 'cozy-flags'
import { useSharingContext } from 'cozy-sharing'
import { useAlert } from 'cozy-ui/transpiled/react/providers/Alert'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { useI18n } from 'twake-i18n'

import { PersonalFolderContext } from './PersonalFolderContext'

import type { File } from '@/components/FolderPicker/types'
import { useFetchLoadedSharingContext } from '@/lib/LoadedSharingContext'
import { joinPath } from '@/lib/path'
import { isDocsWithoutApp } from '@/modules/externalApps/docsWithoutApp'
import {
  getProtectedPointerId,
  isPendingPointerCopy,
  isProtectedPointer,
  pointerAppOf,
  pointerOpenURLOf
} from '@/modules/externalApps/pointerApps'
import { usePointerApps } from '@/modules/externalApps/usePointerApps'
import {
  computeFileType,
  computeApp,
  computePath,
  type InstanceOptionsClient
} from '@/modules/navigation/hooks/helpers'
import { usePublicContext } from '@/modules/public/PublicProvider'
import { getFolderPath, isSpacePath } from '@/modules/routeUtils'
import { isExcalidrawEnabled as computeExcalidrawEnabled } from '@/modules/views/Excalidraw/helpers'
import {
  isOfficeEnabled as computeOfficeEnabled,
  isDirectPdfOpenEnabled
} from '@/modules/views/OnlyOffice/helpers'
import { isPdf } from '@/modules/views/Pdf/helpers'

// The routes of AppRoute that list a shared drive folder, anchored at the root so
// that a modal route nested under another view (/recent/shareddrive/…/move) is not one
const SHARED_DRIVE_FOLDER_ROUTES = [
  '/shareddrive/:driveId/:folderId',
  '/sharings/:tab/shareddrive/:driveId/:folderId',
  '/embed/sharings/:driveId/:folderId'
]

export interface LinkResult {
  app: string
  href: string
  to: Path
  openInNewTab: boolean
  unavailable: boolean
  /** What decides the link is not loaded yet: `openLink` opens once it is */
  isPending: boolean
  isPointerAmbiguous: boolean
}

interface UseFileLinkResult {
  link: LinkResult
  openLink: (evt: React.MouseEvent<HTMLElement>) => void
}

interface SharingContextForFileLink {
  isOwner?: (docId: string) => boolean
  allLoaded?: boolean
  byDocId?: Record<string, unknown>
}

const computeIsSharingsOwner = ({
  file,
  pathname,
  isPublic,
  sharingContext
}: {
  file: File
  pathname: string
  isPublic: boolean
  sharingContext?: SharingContextForFileLink
}): boolean => {
  const isKnownSharedDoc = Boolean(
    file._id && sharingContext?.byDocId?.[file._id]
  )

  return (
    !isPublic &&
    pathname.startsWith('/sharings/') &&
    isKnownSharedDoc &&
    Boolean(sharingContext?.allLoaded) &&
    Boolean(sharingContext?.isOwner?.(file._id))
  )
}

/**
 * useFileLink computes the link to open a file.
 *
 * forceFolderPath is used to force `/folder` in the path
 *
 * To categories files requires different logic for the moment we can distinguishing 10 different cases. You can find the full list in the computeFileType function.
 *
 * Based on this category, we can compute the path to open the file. This path is relative so in case it will be used inside Drive we need to resolve it to use it inside generateWebLink. To work with relative path allows us to use the same logic for both cases (eg. recent, sharing pages)
 *
 * After we will make two types of links:
 * - to: will be used to open the file inside Drive as it based on react-router-dom convention
 * - href: which is regular href that can be used inside a link
 *
 * The first one is useful for link inside Drive and the second one for link outside of external application (eg. Notes, Nextcloud) or that will be opened in a new tab be default.
 *
 */
const useFileLink = (
  file: File,
  {
    forceFolderPath,
    fromFileList,
    fromFolderRow = false
  }: {
    forceFolderPath?: boolean
    fromFileList?: boolean
    fromFolderRow?: boolean
  } = {}
): UseFileLinkResult => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const client = useClient()
  const { isDesktop } = useBreakpoints()
  const isOfficeEnabled = computeOfficeEnabled(isDesktop)
  const isExcalidrawEnabled = computeExcalidrawEnabled()
  const { isPublic } = usePublicContext()
  const sharingContext = useSharingContext() as
    SharingContextForFileLink | undefined
  const isSharingsOwner = computeIsSharingsOwner({
    file,
    pathname,
    isPublic,
    sharingContext
  })

  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
  const cozyUrl = client?.getStackClient().uri as string

  const protectedPointer = isProtectedPointer(file)
  const isPendingCopy = isPendingPointerCopy(file)
  const folderId = matchPath('/folder/:folderId', pathname)?.params.folderId
  const personalFolderId = useContext(PersonalFolderContext)
  const isOwnFolderRow =
    fromFolderRow &&
    !isPublic &&
    !file.driveId &&
    folderId != null &&
    folderId === file.dir_id
  // A row of the shared drive folder being browsed: its members open it, the
  // app of the document decides what they may do
  const driveRoute = SHARED_DRIVE_FOLDER_ROUTES.map(
    path => matchPath({ path, end: false }, pathname)?.params
  ).find(Boolean)
  const isDriveFolderRow =
    fromFolderRow &&
    !isPublic &&
    Boolean(file.driveId) &&
    driveRoute?.driveId === file.driveId &&
    driveRoute?.folderId === file.dir_id
  const canOpenProtectedPointer =
    !isPendingCopy &&
    (isDriveFolderRow ||
      (isOwnFolderRow &&
        folderId === personalFolderId &&
        sharingContext?.allLoaded === true &&
        sharingContext.isOwner?.(folderId) === true &&
        sharingContext.isOwner?.(file._id) === true))
  const type = protectedPointer
    ? null
    : computeFileType(file, {
        isOfficeEnabled,
        isExcalidrawEnabled,
        isPublic,
        cozyUrl
      })
  // A pointer file is opened by the app that declares its mime type, at the
  // path of its manifest, on its client URL (ADR 052)
  const {
    apps,
    loaded: areAppsLoaded,
    failed: hasAppsFailed
  } = usePointerApps({
    enabled: !protectedPointer || canOpenProtectedPointer
  })
  const protectedId =
    protectedPointer && canOpenProtectedPointer
      ? getProtectedPointerId(file)
      : null
  const pointer = protectedPointer
    ? pointerAppOf({ apps, file, externalId: protectedId })
    : pointerAppOf({ apps, file })
  const pointerHref = protectedPointer
    ? pointerOpenURLOf({ apps, file, externalId: protectedId })
    : pointerOpenURLOf({ apps, file })
  const isPointerAmbiguous = pointer === 'ambiguous'
  // Until the sharing data is there, nothing says whether the folder is owned
  const isAwaitingSharing =
    protectedPointer &&
    !isPendingCopy &&
    isOwnFolderRow &&
    Boolean(flag('drive.docs-v2.enabled')) &&
    sharingContext?.allLoaded === false
  const fetchLoadedSharingContext = useFetchLoadedSharingContext() as
    (() => Promise<unknown>) | undefined
  // Before the catalogue answers, "no app" cannot be told from "not known yet"
  const needsApp = protectedPointer
    ? canOpenProtectedPointer
    : isDocsWithoutApp(file, null)
  const isPending =
    isAwaitingSharing || (needsApp && !areAppsLoaded && !hasAppsFailed)
  // Without its app, the document stays where it is: the click tells why
  const unavailable =
    !isPending &&
    (isPointerAmbiguous ||
      (protectedPointer
        ? pointerHref === null
        : isDocsWithoutApp(file, pointerHref)))
  const staysOnPage = isPending || unavailable
  const app =
    pointerHref && pointer && pointer !== 'ambiguous'
      ? pointer.app.slug
      : staysOnPage || type === null
        ? 'drive'
        : computeApp(type)
  const path = isPointerAmbiguous
    ? pathname
    : staysOnPage || type === null
      ? '.'
      : computePath(file, {
          type,
          pathname,
          isPublic,
          client,
          isOwner: isSharingsOwner
        })

  // In the Space frame, twake-embed opens a link to another origin in a new tab
  // before the row handler runs, unless the link already targets one
  const isLeavingSpace = pointerHref !== null && Boolean(isSpacePath(pathname))
  const shouldBeOpenedInNewTab =
    !isPointerAmbiguous &&
    !isPending &&
    (type === 'shortcut' || type === 'nextcloud-file' || isLeavingSpace)

  const currentURL = new URL(window.location.href)
  const currentPathname = currentURL.pathname
  const currentSearchParams = currentURL.searchParams

  // we use relative path because by default react-router-dom will use the structure of routes
  // each level of the path don't have a route but we want to move relatively to the path
  // to have more explanation : https://reactrouter.com/en/main/components/link#relative
  let to = useResolvedPath(path, {
    relative: forceFolderPath ? 'route' : 'path'
  })
  // The folder prefix only makes sense for a relative in-folder path. Types
  // that already resolve to an absolute route (e.g. shared-drive-file ->
  // /shareddrive/...) must be left untouched, otherwise the prefix produces a
  // malformed /folder/<dir_id>/shareddrive/... link.
  if (
    forceFolderPath &&
    !staysOnPage &&
    !shouldBeOpenedInNewTab &&
    !path.startsWith('/')
  ) {
    to = {
      ...to,
      pathname:
        type === 'directory'
          ? getFolderPath(file._id)
          : getFolderPath(file.dir_id) + to.pathname
    }
  }
  if (pathname.startsWith('/sharings/')) {
    to = { ...to, search }
  }

  // we need to merge the searchParams of the current url and the new one created in computed path
  // for example, to keep the sharecode in public context
  const searchParams = new URLSearchParams({
    ...Object.fromEntries(currentSearchParams.entries()),
    ...Object.fromEntries(new URLSearchParams(to.search).entries())
  })

  // nextcloud-file is a special case because Nextcloud are not in cozy ecosystem
  // so we open their link directly
  const href = pointerHref
    ? pointerHref
    : type === 'nextcloud-file'
      ? path
      : generateWebLink({
          slug: app,
          cozyUrl,
          subDomainType: (
            client as InstanceOptionsClient | null
          )?.getInstanceOptions().subdomain as string,
          // Inside notes, we need to add / at the end of /public/ or /preview/ to avoid 409 error
          pathname:
            type === 'public-note-same-instance'
              ? joinPath(currentPathname, '')
              : currentPathname,
          searchParams: searchParams as unknown as unknown[],
          hash: to.pathname
        })

  const listPdfId = fromFileList && !isPublic && isPdf(file) ? file._id : null
  const { showAlert } = useAlert()
  const { t } = useI18n()
  const hasGenericUnavailability = protectedPointer || isPointerAmbiguous
  const open = useCallback(
    ({ isNewTabRequested }: { isNewTabRequested: boolean }) => {
      if (unavailable) {
        showAlert({
          message: t(
            isPendingCopy
              ? 'Files.pointer.copying'
              : hasGenericUnavailability
                ? 'FileOpenerExternal.unavailable'
                : 'Files.pointer.unavailable'
          ),
          severity: 'secondary'
        })
      } else if (isNewTabRequested || shouldBeOpenedInNewTab) {
        window.open(href, '_blank', 'noopener,noreferrer')
      } else if (app === 'drive') {
        if (listPdfId && isDirectPdfOpenEnabled()) {
          navigate(to, {
            state: { directPdfId: listPdfId, returnToList: pathname + search }
          })
        } else {
          navigate(to)
        }
      } else {
        window.location.href = href
      }
    },
    [
      app,
      href,
      navigate,
      to,
      shouldBeOpenedInNewTab,
      listPdfId,
      pathname,
      search,
      unavailable,
      isPendingCopy,
      hasGenericUnavailability,
      showAlert,
      t
    ]
  )

  // A click made while the catalogue loads, dropped if the user moves meanwhile
  const [pendingClick, setPendingClick] = useState<{
    isNewTabRequested: boolean
    pathname: string
  } | null>(null)
  useEffect(() => {
    if (!pendingClick || isPending) return
    setPendingClick(null)
    if (pendingClick.pathname === pathname) open(pendingClick)
  }, [pendingClick, isPending, pathname, open])

  const openLink = useCallback(
    (evt: React.MouseEvent<HTMLElement>) => {
      const isNewTabRequested = evt.ctrlKey || evt.metaKey || evt.shiftKey
      if (!isPending) {
        open({ isNewTabRequested })
        return
      }
      setPendingClick({ isNewTabRequested, pathname })
      if (isAwaitingSharing) {
        // Sharing data that fails to load would leave the click unanswered
        void fetchLoadedSharingContext?.().catch(() => {
          setPendingClick(null)
          showAlert({
            message: t('FileOpenerExternal.unavailable'),
            severity: 'secondary'
          })
        })
      }
    },
    [
      isPending,
      isAwaitingSharing,
      fetchLoadedSharingContext,
      pathname,
      open,
      showAlert,
      t
    ]
  )

  return {
    link: {
      app,
      href,
      to,
      openInNewTab: shouldBeOpenedInNewTab,
      unavailable,
      isPending,
      isPointerAmbiguous
    },
    openLink
  }
}

export { computeIsSharingsOwner, useFileLink }
