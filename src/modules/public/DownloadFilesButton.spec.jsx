import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import { DownloadFilesButton } from './DownloadFilesButton'
import AppLike from 'test/components/AppLike'

const file = { _id: 'file', _type: 'io.cozy.files', type: 'file' }
const pointer = { ...file, _id: 'pointer', pointer: {} }

afterEach(() => flag.mockReset())

it.each([
  ['ordinary files', [file], true, true],
  ['a mixed batch', [file, pointer], true, false],
  ['a mixed batch with the feature off', [file, pointer], false, true]
])(
  'renders the public download button as expected for %s',
  (_, files, enabled, visible) => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled' && enabled)
    render(
      <AppLike client={createMockClient({})}>
        <DownloadFilesButton files={files} />
      </AppLike>
    )

    if (visible) {
      expect(
        screen.getByRole('button', { name: 'Download' })
      ).toBeInTheDocument()
    } else {
      expect(screen.queryByRole('button', { name: 'Download' })).toBe(null)
    }
  }
)
