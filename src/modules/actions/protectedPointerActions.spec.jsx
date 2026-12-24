import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'
import ActionsMenu from 'cozy-ui/transpiled/react/ActionsMenu'
import { makeActions } from 'cozy-ui/transpiled/react/ActionsMenu/Actions'
import { useI18n } from 'twake-i18n'

import AppLike from 'test/components/AppLike'

import { duplicateTo } from '@/modules/actions/components/duplicateTo'
import { details } from '@/modules/actions/details'
import { download } from '@/modules/actions/download'
import { infos } from '@/modules/actions/infos'
import { qualify } from '@/modules/actions/qualify'
import { rename } from '@/modules/actions/rename'
import { select } from '@/modules/actions/select'
import { versions } from '@/modules/actions/versions'

const file = {
  _id: 'file',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'document.txt'
}
const pointer = {
  ...file,
  _id: 'pointer',
  mime: 'application/vnd.twake.grist',
  pointer: { externalId: 'external' }
}
const pointerActionLabels = [
  'Download',
  'History',
  'Details',
  'Details and qualification',
  'Categorize',
  'Duplicate to…'
]

const FileActionsMenu = ({ docs, options }) => {
  const { t } = useI18n()
  const actions = makeActions(
    [download, versions, details, infos, qualify, duplicateTo, rename, select],
    { t, hasWriteAccess: true, ...options }
  )

  return (
    <ActionsMenu
      open
      anchorReference="anchorPosition"
      anchorPosition={{ top: 1, left: 1 }}
      actions={actions}
      docs={docs}
    />
  )
}

const renderMenu = (docs, { enabled = true, ...options } = {}) => {
  flag.mockImplementation(
    name =>
      name === 'drive.new-file-viewer-ui.enabled' ||
      (name === 'drive.docs-v2.enabled' && enabled)
  )
  render(
    <AppLike client={createMockClient({})}>
      <FileActionsMenu docs={docs} options={options} />
    </AppLike>
  )
}

afterEach(() => flag.mockReset())

it.each([
  ['an ordinary file', file, true],
  ['a pointer with the feature off', pointer, false]
])('keeps the existing actions for %s', (_label, doc, enabled) => {
  renderMenu([doc], { enabled })

  for (const label of pointerActionLabels) {
    expect(screen.getByText(label)).toBeInTheDocument()
  }
})

it('hides the inapplicable actions for a protected pointer, but keeps Rename', () => {
  renderMenu([pointer])

  expect(screen.getByText('Rename')).toBeInTheDocument()
  for (const label of pointerActionLabels) {
    expect(screen.queryByText(label)).toBe(null)
  }
})

it('does not make Download or Duplicate available for a mixed selection', () => {
  renderMenu([file, pointer])

  expect(screen.getByText('Select items')).toBeInTheDocument()
  expect(screen.queryByText('Download')).toBe(null)
  expect(screen.queryByText('Duplicate to…')).toBe(null)
})

it('keeps the existing Duplicate permission check for ordinary files', () => {
  renderMenu([file], { canDuplicate: false })

  expect(screen.getByText('Download')).toBeInTheDocument()
  expect(screen.queryByText('Duplicate to…')).toBe(null)
})

it('does not offer an implicit select-all archive containing a known pointer', () => {
  renderMenu([file], {
    isSelectAll: true,
    displayedFolder: { id: 'folder', type: 'directory' },
    folderItems: [file, pointer]
  })

  expect(screen.getByText('Rename')).toBeInTheDocument()
  expect(screen.queryByText('Download')).toBe(null)
})
