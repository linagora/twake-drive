import { act, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { Link, Route, Routes } from 'react-router-dom'

import CozyClient, { createMockClient, useQuery } from 'cozy-client'
import flag from 'cozy-flags'
import CozyRealtime from 'cozy-realtime'

import { DriveFileViewer } from './DriveFileViewer'
import AppLike from 'test/components/AppLike'

import { useRedirectLink } from '@/hooks/useRedirectLink'
import { useFileLink } from '@/modules/navigation/hooks/useFileLink'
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
// Resolve the library's action slots without mounting a PDF renderer.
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
          <span>{files[currentIndex].name}</span>
          {onCloseRequest && <button onClick={onCloseRequest}>Close</button>}
          {componentsProps?.showContent && (
            <PdfContent file={files[currentIndex]} />
          )}
          {['ToolbarButtons', 'FooterActionButtons'].map(name => (
            <React.Fragment key={name}>
              {extractChildrenCompByName({
                children,
                name,
                file: files[currentIndex]
              })}
            </React.Fragment>
          ))}
        </>
      )
    }
  }
})

const FileRow = ({ file }) => {
  const { openLink } = useFileLink(file, { fromFileList: true })
  return <button onClick={openLink}>Open</button>
}

const Editor = () => {
  const { redirectBack } = useRedirectLink()
  return <button onClick={redirectBack}>Return</button>
}

const setup = ({
  office,
  direct,
  fromList = false,
  officeEnabled = true,
  mime = 'application/pdf',
  pdf,
  write = true,
  driveId = null,
  canWrite = true,
  sharedPath = null,
  rootId,
  filePath = '/share/nested/report.pdf',
  rootCanWrite = canWrite,
  disablePdfEditing = false,
  fileCanWrite = true,
  loaded = true,
  fetchRecipients = async () => ({ data: [] }),
  member
}) => {
  const file = {
    id: 'report',
    _id: 'report',
    type: 'file',
    _type: 'io.cozy.files',
    name: 'report.pdf',
    mime,
    path: filePath,
    dir_id: 'nested'
  }
  const parent = driveId ? `/shareddrive/${driveId}` : '/folder'
  const viewer = `${parent}/file/report?tab=mine`
  window.location.hash = fromList ? '#/folder?tab=mine' : `#${viewer}`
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
        'drive.onlyoffice.pdf-open-directly.enabled': direct,
        'drive.office.enabled': officeEnabled,
        'drive.office.touchScreen.enabled': officeEnabled,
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
          path="/folder"
          element={
            driveId ? (
              <Link
                to={viewer}
                state={{
                  directPdfId: file.id,
                  returnToList: '/folder?tab=mine'
                }}
              >
                Open
              </Link>
            ) : (
              <FileRow file={file} />
            )
          }
        />
        <Route path="/onlyoffice/:fileId" element={<Editor />} />
        <Route
          path={
            driveId
              ? '/shareddrive/:driveId/file/:fileId'
              : '/folder/file/:fileId'
          }
          element={
            <DriveFileViewer
              files={[file]}
              currentIndex={0}
              disablePdfEditing={disablePdfEditing}
            />
          }
        />
        <Route path="*" element={<span>Editor</span>} />
      </Routes>
    </AppLike>
  )
  const { rerender } = render(page(member))
  return { viewer, updateMember: value => rerender(page(value)) }
}

it('opens an editable PDF directly and returns to the original list', () => {
  setup({ office: true, direct: true, fromList: true })
  fireEvent.click(screen.getByText('Open'))
  const [path, search] = window.location.hash.slice(1).split('?')
  expect(path).toBe('/onlyoffice/report')
  expect(new URLSearchParams(search).get('fromEdit')).toBe('true')
  fireEvent.click(screen.getByText('Return'))
  expect(window.location.hash).toBe('#/folder?tab=mine')
  expect(screen.queryByText('Open')).toBeInTheDocument()
})

it.each([null, false])(
  'keeps manual Edit and returns to the preview with direct=%s',
  direct => {
    setup({ office: true, direct, fromList: true })
    fireEvent.click(screen.getByText('Open'))
    expect(window.location.hash).toBe('#/folder/file/report')
    fireEvent.click(screen.getByTestId('pdf-edit-button'))
    fireEvent.click(screen.getByText('Return'))
    expect(window.location.hash).toBe('#/folder/file/report')
    expect(screen.queryByTestId('pdf-edit-button')).toBeInTheDocument()
  }
)

it.each([
  { officeEnabled: false },
  { canWrite: false },
  { office: false },
  { write: false },
  { mime: 'image/png' }
])('keeps the preview when OnlyOffice Edit is unavailable: %j', options => {
  setup({ office: true, direct: true, fromList: true, ...options })
  fireEvent.click(screen.getByText('Open'))
  expect(window.location.hash).toBe('#/folder/file/report')
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
})

it('keeps a PDF preview link readable even with direct opening enabled', () => {
  const { viewer } = setup({ office: true, direct: true })
  expect(window.location.hash).toBe(`#${viewer}`)
  expect(screen.queryByTestId('pdf-edit-button')).toBeInTheDocument()
})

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

it('can keep a writable PDF in the viewer without offering the Office editor', () => {
  const { viewer } = setup({
    office: true,
    pdf: false,
    write: true,
    disablePdfEditing: true
  })
  expect(screen.queryByTestId('pdf-edit-button')).toBe(null)
  expect(window.location.hash).toBe(`#${viewer}`)
})

it('still opens the Office editor from a writable ordinary PDF', () => {
  setup({ office: true, pdf: false, write: true })
  fireEvent.click(screen.getByTestId('pdf-edit-button'))
  expect(screen.getByText('Editor')).toBeInTheDocument()
  expect(window.location.hash).toMatch(
    /^#\/onlyoffice\/report\?.*fromEdit=true/
  )
})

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

it.each([true, false])(
  'waits for shared PDF access before choosing the destination (readOnly=%s)',
  async readOnly => {
    let request = Promise.withResolvers()
    const { viewer } = setup({
      driveId: 'team',
      office: true,
      direct: true,
      fromList: true,
      canWrite: false,
      member: {
        status: 'ready',
        instance: 'https://bob.example',
        read_only: readOnly
      },
      fetchRecipients: () => request.promise
    })
    fireEvent.click(screen.getByText('Open'))
    expect(screen.queryByText('report.pdf')).toBe(null)
    expect(screen.queryByText('Editor')).toBe(null)
    await act(async () => request.resolve(scopedAccess(readOnly)))
    if (readOnly) {
      expect(window.location.hash).toBe('#' + viewer)
      expect(screen.queryByText('report.pdf')).toBeInTheDocument()

      request = Promise.withResolvers()
      const socket = CozyRealtime.mock.results.at(-1).value
      const [, reconnect] = socket.on.mock.calls.find(
        ([event]) => event === 'ready'
      )
      act(() => reconnect())
      expect(screen.queryByText('report.pdf')).toBeInTheDocument()
      await act(async () => request.resolve(scopedAccess(true)))
    } else {
      expect(window.location.hash.split('?')[0]).toBe(
        '#/onlyoffice/team/report'
      )
    }
  }
)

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
