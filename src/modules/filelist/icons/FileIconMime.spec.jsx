import { render, screen } from '@testing-library/react'
import React from 'react'

import { Q, createMockClient } from 'cozy-client'
import flag from 'cozy-flags'

import { docsng, gristng } from '../../../../test/dummies/pointerAppManifests'
import FileIconMime from './FileIconMime'
import AppLike from 'test/components/AppLike'

jest.mock('cozy-ui-plus/dist/AppIcon', () => ({ app }) => (
  <span>badge of {app.slug}</span>
))

const installedApps = [docsng, gristng].map(app => ({
  ...app,
  _id: app.slug,
  _type: 'io.cozy.apps',
  magic_folder: app.name
}))

const renderAppFolder = slug =>
  render(
    <AppLike
      client={createMockClient({
        queries: {
          'io.cozy.apps': {
            doctype: 'io.cozy.apps',
            definition: Q('io.cozy.apps'),
            data: installedApps
          }
        }
      })}
    >
      <FileIconMime
        file={{
          type: 'directory',
          name: 'Tableurs (1)',
          referenced_by: [{ type: 'io.cozy.apps', id: `io.cozy.apps/${slug}` }]
        }}
      />
    </AppLike>
  )

describe('FileIconMime', () => {
  afterEach(() => {
    flag.mockImplementation(() => false)
  })

  it.each([
    ['gristng', 'drive.docs-v2.enabled'],
    ['docsng', 'drive.grist-v2.enabled']
  ])(
    'should badge the folder of the installed %s with only %s on',
    (slug, enabled) => {
      flag.mockImplementation(name => name === enabled)

      renderAppFolder(slug)

      expect(screen.getByText(`badge of ${slug}`)).toBeInTheDocument()
    }
  )

  it('should badge no app folder with both pointer flags off', () => {
    renderAppFolder('gristng')

    expect(screen.queryByText('badge of gristng')).toBe(null)
  })

  it('should render a folder whose decorations are not strings', () => {
    // Given
    const folder = {
      type: 'directory',
      name: 'Administrative',
      metadata: { decorations: { color: 12345, icon: { a: 1 } } }
    }

    // When
    const { container } = render(<FileIconMime file={folder} />)

    // Then
    expect(container.querySelector('svg')).toBeInTheDocument()
  })
})
