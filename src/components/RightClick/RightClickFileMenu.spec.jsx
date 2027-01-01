import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import { useI18n } from 'twake-i18n'

import AppLike from 'test/components/AppLike'
import { generateFile } from 'test/generate'

import RightClickFileMenu from '@/components/RightClick/RightClickFileMenu'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { rename } from '@/modules/actions/rename'
import { useSelectionContext } from '@/modules/selection/SelectionProvider'

const FileList = ({ files }) => {
  const { t } = useI18n()
  const { isSelectionBarVisible, selectedItems, toggleSelectedItem } =
    useSelectionContext()
  useKeyboardShortcuts({ items: files })
  const actions = [{ rename: rename({ t, hasWriteAccess: true }) }]

  return (
    <>
      {files.map(file => (
        <RightClickFileMenu key={file._id} doc={file} actions={actions}>
          <button onClick={() => toggleSelectedItem(file)}>{file.name}</button>
        </RightClickFileMenu>
      ))}
      {isSelectionBarVisible && (
        <div role="toolbar">
          {selectedItems.map(({ name }) => name).join(', ')}
        </div>
      )}
    </>
  )
}

// Seen while working on https://github.com/linagora/twake-drive/pull/4780
describe('RightClickFileMenu selection', () => {
  const getFile = () => screen.getByRole('button', { hidden: true })
  const getBar = () => screen.queryByRole('toolbar', { hidden: true })

  const rightClickFile = () => {
    render(
      <AppLike client={createMockClient({})}>
        <FileList files={[generateFile({ i: 1 })]} />
      </AppLike>
    )
    fireEvent.contextMenu(getFile())
    expect(getBar()).toHaveTextContent('foobar1.pdf')
  }

  it('leaves no selection bar once the file is deselected', () => {
    rightClickFile()

    fireEvent.click(getFile())

    expect(getBar()).toBe(null)
  })

  it.each([
    ['copied', 'c'],
    ['cut', 'x']
  ])('leaves no selection bar once the file is %s', (_, key) => {
    rightClickFile()

    fireEvent.keyDown(document.body, { key, ctrlKey: true })

    expect(getBar()).toBe(null)
  })
})
