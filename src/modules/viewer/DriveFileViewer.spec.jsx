import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Link, Route, Routes } from 'react-router-dom'

import CozyClient, { createMockClient, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import CozyRealtime from 'cozy-realtime'

import { DriveFileViewer } from './DriveFileViewer'
import AppLike from 'test/components/AppLike'

import { useRedirectLink } from '@/hooks/useRedirectLink'
import SharedRootViewer from '@/modules/views/SharedDrive/FilesViewerSharedDriveRootFile'

jest.mock('@/modules/viewer/FilesViewer', () => ({
  __esModule: true,
  default: ({ files, onClose }) => (
    <DriveFileViewer files={files} currentIndex={0} onCloseRequest={onClose} />
  )
}))

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('cozy-realtime', () =>
  jest.fn().mockImplementation(() => ({
    subscribe: jest.fn(),
    on: jest.fn(),
    removeListener: jest.fn(),
    stop: jest.fn()
  }))
)
// Use the library's actual footer slot, without requiring a PDF renderer.
// The desktop PDF toolbar and mobile footer are exercised in Playwright.
jest.mock('cozy-viewer', () => {
  const { extractChildrenCompByName } = jest.requireActual(
    'cozy-viewer/dist/Footer/helpers'
  )
  const { useExtendI18n } = jest.requireActual('twake-i18n')
  const { locales } = jest.requireActual('cozy-viewer/dist/locales')
  const withFileUrl = jest.requireActual(
    'cozy-viewer/dist/hoc/withFileUrl'
  ).default
  const PdfContent = withFileUrl(({ url }) => <output>{url}</output>)
  return {
    ...jest.requireActual('cozy-viewer'),
    __esModule: true,
    default: function ViewerFooter({
      files,
      currentIndex,
      children,
      componentsProps,
      onCloseRequest
    }) {
      useExtendI18n(locales)
      return (
        <>
          {onCloseRequest && <button onClick={onCloseRequest}>Close</button>}
          {componentsProps?.showContent && (
            <PdfContent file={files[currentIndex]} />
          )}
          {extractChildrenCompByName({
            children,
            name: 'FooterActionButtons',
            file: files[currentIndex]
          })}
        </>
      )
    }
  }
})

const setup = ({
  office,
  pdf,
  write = true,
  driveId = null,
  canWrite = true,
  sharedPath = null,
  rootId,
  filePath = '/share/nested/report.pdf',
  rootCanWrite = canWrite,
  fileCanWrite = true,
  loaded = true,
  fetchRecipients = async () => ({ data: [] }),
  member
}) => {
  const file = {
    id: 'report',
    name: 'report.pdf',
    mime: 'application/pdf',
    path: filePath,
    dir_id: 'nested'
  }
  const parent = driveId ? `/shareddrive/${driveId}` : '/folder'
  const viewer = `${parent}/file/report?tab=mine`
  window.location.hash = `#${viewer}`
  const makeSharing = currentMember => ({
    sharings: currentMember ? [{ id: 'child' }] : [],
    allLoaded: loaded,
    getSharedParentPath: () => sharedPath,
    getSharingById: id =>
      id === 'child'
        ? {
            attributes: { active: true, owner: false, members: [currentMember] }
          }
        : null,
    hasWriteAccess: (id, scope) => {
      if (driveId) return scope === driveId && canWrite
      if (sharedPath)
        return id === (rootId || 'nested') ? rootCanWrite : fileCanWrite
      return canWrite
    }
  })
  useQuery.mockReturnValue({
    fetchStatus: 'loaded',
    data: rootId ? [{ id: rootId, path: sharedPath }] : []
  })
  flag.mockImplementation(
    key =>
      ({
        'drive.office.enabled': true,
        'drive.office.touchScreen.enabled': true,
        'drive.office.write': write,
        'drive.onlyoffice.pdf-editing.enabled': office,
        'drive.pdf-editor.enabled': pdf
      })[key] ?? null
  )
  const client = createMockClient({
    clientOptions: { uri: 'https://bob.example' }
  })
  const query = client.query.bind(client)
  client.requestQuery = fetchRecipients
  client.query = (definition, options) =>
    definition.doctype === 'io.cozy.sharings.recipients'
      ? CozyClient.prototype.query.call(client, definition, options)
      : query(definition, options)
  const page = currentMember => (
    <AppLike client={client} sharingContextValue={makeSharing(currentMember)}>
      <Routes>
        <Route
          path={
            driveId
              ? '/shareddrive/:driveId/file/:fileId'
              : '/folder/file/:fileId'
          }
          element={<DriveFileViewer files={[file]} currentIndex={0} />}
        />
        <Route path="*" element={<span>Editor</span>} />
      </Routes>
    </AppLike>
  )
  const { rerender } = render(page(member))
  return { viewer, updateMember: value => rerender(page(value)) }
}

it('keeps the displayed PDF and the Edit destination together when the old URL resolves last', async () => {
  const client = createMockClient({})
  const pending = Promise.withResolvers()
  client.collection = () => ({
    getDownloadLinkById: id =>
      id === 'first' ? pending.promise : Promise.resolve('content of second')
  })
  useQuery.mockReturnValue({ data: [] })
  flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
  const files = ['first', 'second'].map(id => ({
    id,
    _id: id,
    name: id,
    class: 'pdf'
  }))
  const viewer = index => (
    <AppLike client={client}>
      <DriveFileViewer
        files={files}
        currentIndex={index}
        isPublic
        canWritePdf
        componentsProps={{ showContent: true }}
      />
    </AppLike>
  )
  const { rerender } = render(viewer(0))
  rerender(viewer(1))
  expect(await screen.findByText('content of second')).toBeInTheDocument()
  await act(async () => pending.resolve('content of first'))
  expect(screen.getByText('content of second')).toBeInTheDocument()
  fireEvent.click(screen.getByTestId('pdf-edit-button'))
  expect(window.location.hash).toMatch(/^#\/pdf\/second\?/)
})

it('returns to the shared root viewer and closes it to the original entry', () => {
  const root = '/shareddrive/team/file/report'
  const origin = '/allFiles'
  const file = { id: 'report', _id: 'report', name: 'report.pdf', class: 'pdf' }
  useQuery.mockReturnValue({ fetchStatus: 'loaded', lastFetch: 1, data: file })
  flag.mockImplementation(key => key === 'drive.pdf-editor.enabled')
  const Editor = () => {
    const { redirectBack } = useRedirectLink()
    return <button onClick={redirectBack}>Return</button>
  }
  window.location.hash = `#${origin}`
  render(
    <AppLike
      client={createMockClient({})}
      sharingContextValue={{
        allLoaded: true,
        hasWriteAccess: () => true
      }}
    >
      <Routes>
        <Route
          path={origin}
          element={
            <Link to={root} state={{ fromPathname: origin }}>
              Open root PDF
            </Link>
          }
        />
        <Route
          path="/shareddrive/:driveId/file/:fileId"
          element={<SharedRootViewer />}
        />
        <Route path="/pdf/:driveId/:fileId" element={<Editor />} />
      </Routes>
    </AppLike>
  )
  fireEvent.click(screen.getByText('Open root PDF'))
  fireEvent.click(screen.getByTestId('pdf-edit-button'))
  fireEvent.click(screen.getByText('Return'))
  expect(window.location.hash).toBe(`#${root}`)
  fireEvent.click(screen.getByText('Close'))
  expect(screen.getByText('Open root PDF')).toBeInTheDocument()
})

it.each([
  [false, false, true, null],
  [true, false, true, 'onlyoffice'],
  [false, true, true, 'pdf'],
  [true, true, true, 'onlyoffice'],
  [true, true, false, 'pdf'],
  [true, false, false, null]
])(
  'routes Edit with Office PDF=%s, Drive PDF=%s, Office write=%s',
  (office, pdf, write, editor) => {
    const { viewer } = setup({ office, pdf, write, driveId: 'team' })
    expect(window.location.hash).toBe(`#${viewer}`)
    if (!editor) {
      expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
      return
    }
    fireEvent.click(screen.getByTestId('pdf-edit-button'))
    expect(screen.getByText('Editor')).toBeInTheDocument()
    const [path, search] = window.location.hash.slice(1).split('?')
    expect(path).toBe(`/${editor}/team/report`)
    const params = new URLSearchParams(search)
    expect(params.get('redirectLink')).toBe(`drive#${viewer}`)
    expect(params.get('fromEdit')).toBe(editor === 'onlyoffice' ? 'true' : null)
  }
)

const scopedAccess = readOnly => ({
  data: [
    {
      id: 'team/report/bob',
      _id: 'team/report/bob',
      _type: 'io.cozy.sharings.recipients',
      drive_id: 'team',
      file_id: 'report',
      sources: [{ sharing_id: 'child', member_index: 0, read_only: readOnly }]
    }
  ]
})

it('revalidates a promotion and a move without granting access from the old scope', async () => {
  const reader = {
    status: 'ready',
    instance: 'https://bob.example',
    read_only: true
  }
  let request = Promise.withResolvers()
  const { updateMember } = setup({
    driveId: 'team',
    canWrite: false,
    pdf: true,
    member: reader,
    fetchRecipients: () => request.promise
  })
  await act(async () => request.resolve(scopedAccess(true)))
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)

  request = Promise.withResolvers()
  updateMember({ ...reader, read_only: false })
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
  await act(async () => request.resolve(scopedAccess(false)))
  expect(screen.getByTestId('pdf-edit-button')).toBeInTheDocument()

  const socket = CozyRealtime.mock.results.at(-1).value
  const [, , updateFile] = socket.subscribe.mock.calls.find(
    ([event]) => event === 'updated'
  )
  act(() => updateFile({ _id: 'unrelated', type: 'file' }))
  expect(screen.getByTestId('pdf-edit-button')).toBeInTheDocument()

  const moved = Promise.withResolvers()
  request = moved
  act(() => updateFile({ _id: 'report', dir_id: 'outside' }))
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)

  request = Promise.withResolvers()
  act(() => updateFile({ _id: 'outside', type: 'directory' }))
  await act(async () => moved.resolve(scopedAccess(false)))
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
  await act(async () => request.resolve({ data: [] }))
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
})

it.each([
  ['ready', 'https://bob.example', true],
  ['pending', 'https://bob.example', false],
  ['ready', 'https://charlie.example', false]
])(
  'uses the accepted write membership of the current instance (%s, %s)',
  async (status, instance, writable) => {
    const access = Promise.withResolvers()
    setup({
      office: false,
      pdf: true,
      driveId: 'team',
      canWrite: false,
      member: { status, instance, read_only: false },
      fetchRecipients: () => access.promise
    })
    await act(async () => access.resolve(scopedAccess(false)))
    if (!writable) {
      expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
      return
    }
    fireEvent.click(screen.getByTestId('pdf-edit-button'))
    expect(window.location.hash).toMatch(/^#\/pdf\/team\/report\?/)
  }
)

it('still enables the nested root lookup when base write access is denied', () => {
  useQuery.mockClear()
  setup({
    pdf: true,
    sharedPath: '/share',
    rootId: 'shared-folder',
    fileCanWrite: false
  })
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
  expect(
    useQuery.mock.calls.some(([, options]) => options.enabled === true)
  ).toBe(true)
})

it.each([
  ['read-only drive', { driveId: 'team', canWrite: false }, false],
  ['sharing still loading', { loaded: false }, false],
  [
    'read-only inherited classic sharing',
    { sharedPath: '/share', rootId: 'shared-folder', rootCanWrite: false },
    false
  ],
  ['unresolved classic sharing', { sharedPath: '/share' }, false],
  [
    'base permission denied despite writable classic root',
    { sharedPath: '/share', rootId: 'shared-folder', fileCanWrite: false },
    false
  ],
  [
    'writable immediate classic root',
    { sharedPath: '/share', filePath: '/share/report.pdf' },
    true
  ],
  [
    'read-only immediate classic root',
    {
      sharedPath: '/share',
      filePath: '/share/report.pdf',
      rootCanWrite: false
    },
    false
  ],
  [
    'writable inherited classic sharing',
    { sharedPath: '/share', rootId: 'shared-folder' },
    true
  ]
])('checks file and ancestor permissions: %s', async (_, context, enabled) => {
  await act(async () => setup({ office: true, pdf: true, ...context }))
  if (enabled) expect(screen.getByTestId('pdf-edit-button')).toBeInTheDocument()
  else expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
})
