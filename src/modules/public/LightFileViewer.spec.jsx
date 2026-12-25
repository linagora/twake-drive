import { render } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'
import flag from 'cozy-flags'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import I18n from 'twake-i18n'

import LightFileViewer from './LightFileViewer'
import AppLike from 'test/components/AppLike'

jest.mock('cozy-intent', () => ({
  WebviewIntentProvider: ({ children }) => children,
  useWebviewIntent: () => ({ call: () => {} })
}))
jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  __esModule: true,
  default: jest.fn()
}))
// used inside cozy-viewer
jest.mock('cozy-client/dist/models/permission', () => ({
  ...jest.requireActual('cozy-client/dist/models/permission'),
  isDocumentReadOnly: jest.fn().mockResolvedValue(false)
}))

const client = new createMockClient({})

const setup = ({
  isDesktop = false,
  isMobile = false,
  files = [{ id: '01', type: 'file', name: 'fileName.txt' }]
} = {}) => {
  useBreakpoints.mockReturnValue({ isDesktop, isMobile })
  const root = render(
    <AppLike client={client}>
      <I18n lang="en" dictRequire={() => ''}>
        <LightFileViewer files={files} />
      </I18n>
    </AppLike>
  )

  return { root }
}

describe('LightFileViewer', () => {
  describe('on Mobile and Tablet', () => {
    it('should have the sharing banner and public toolbar but no viewer toolbar', () => {
      jest.spyOn(console, 'error').mockImplementation() // TODO: to be removed with https://github.com/cozy/cozy-libs/pull/1457
      jest.spyOn(console, 'warn').mockImplementation()

      const { root } = setup({ isMobile: true })
      const { queryByTestId, queryAllByRole } = root

      expect(queryAllByRole('link')[0].getAttribute('href')).toBe(
        'https://twake.app'
      ) // This is the sharing banner
      expect(queryByTestId('public-toolbar')).toBeTruthy()
      expect(queryByTestId('viewer-toolbar')).toBeFalsy()
    })
  })

  describe('on Desktop', () => {
    it('should have the sharing banner and viewer toolbar but no public toolbar', () => {
      const { root } = setup({ isDesktop: true })
      const { queryByTestId, queryAllByRole } = root

      expect(queryAllByRole('link')[0].getAttribute('href')).toBe(
        'https://twake.app'
      ) // This is the sharing banner
      expect(queryByTestId('public-toolbar')).toBeFalsy()
      expect(queryByTestId('viewer-toolbar')).toBeTruthy()
    })
  })
})

describe('LightFileViewer on a Docs file', () => {
  const docs = {
    id: '02',
    type: 'file',
    name: 'Plan.docs-note',
    mime: 'application/vnd.twake.docs',
    metadata: { externalId: 'd1' }
  }

  afterEach(() => {
    flag.mockImplementation(() => false)
  })

  it('says where it opens instead of offering an empty file', () => {
    flag.mockImplementation(name =>
      ['drive.docs-v2.enabled', 'drive.grist-v2.enabled'].includes(name)
    )

    const { root } = setup({ isDesktop: true, files: [docs] })

    expect(root.getByTestId('pointer-unavailable')).toBeInTheDocument()
    expect(root.queryByTestId('viewer-toolbar')).toBeNull()
  })

  it('does not mount the public viewer for a protected Grist pointer', () => {
    flag.mockImplementation(name =>
      ['drive.docs-v2.enabled', 'drive.grist-v2.enabled'].includes(name)
    )
    const grist = {
      ...docs,
      _type: 'io.cozy.files',
      name: 'Budget.grist',
      mime: 'application/vnd.twake.grist',
      pointer: { externalId: 'protected-id' }
    }

    const { root } = setup({ isDesktop: true, files: [grist] })

    expect(root.getByTestId('pointer-unavailable')).toBeInTheDocument()
    expect(root.queryByTestId('viewer-toolbar')).toBe(null)
  })
})
