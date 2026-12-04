import React, { Suspense, lazy } from 'react'
import { Navigate, Route, useParams } from 'react-router-dom'

import { isQueryLoading, useQuery } from 'cozy-client'

import Loader from '@/components/Loader'
import { usePublicPdfWriteAccess } from '@/modules/viewer/usePublicPdfWriteAccess'
import { buildFileOrFolderByIdQuery } from '@/queries'

// The editor pulls in @embedpdf/react-pdf-viewer (several MB of JS plus the
// Pdfium wasm), so it must stay out of the entry chunks: only visitors who
// actually open a /pdf route should download it.
const PdfView = lazy(() => import('@/modules/views/Pdf'))

const LazyPdfView = props => (
  <Suspense fallback={<Loader />}>
    <PdfView {...props} />
  </Suspense>
)

// The route fragments are returned from plain functions (not components) so that
// React Router's createRoutesFromChildren still sees the <Route> elements
// directly when they are spread into <Routes>.

/**
 * Private (logged-in) PDF editor routes, with or without a shared-drive id.
 *
 * @returns {React.ReactElement}
 */
export const getPdfRoutes = () => (
  <>
    <Route path="pdf/:fileId" element={<LazyPdfView />} />
    <Route path="pdf/:driveId/:fileId" element={<LazyPdfView />} />
  </>
)

function PublicPdfEditorRoute() {
  const { fileId } = useParams()
  const query = buildFileOrFolderByIdQuery(fileId)
  const result = useQuery(query.definition, query.options)
  const file =
    result.fetchStatus !== 'error' && result.data?.id === fileId
      ? result.data
      : null
  const { canWrite, pending } = usePublicPdfWriteAccess(file)
  if (isQueryLoading(result) || pending) return <Loader />
  return canWrite ? <LazyPdfView isPublic /> : <Navigate to="/" replace />
}

export function getPublicPdfRoutes() {
  return <Route path="pdf/:fileId" element={<PublicPdfEditorRoute />} />
}
