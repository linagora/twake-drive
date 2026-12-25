import { render, screen, waitFor } from '@testing-library/react'
import React from 'react'

import { CozyProvider } from 'cozy-client'
import flag from 'cozy-flags'
import { Intents } from 'cozy-interapp'
import useBreakpoints from 'cozy-ui/transpiled/react/providers/Breakpoints'
import CozyTheme from 'cozy-ui-plus/dist/providers/CozyTheme'

import { PointerShareDialog } from './PointerShareDialog'
import { TestI18n } from 'test/components/AppLike'

jest.mock('cozy-ui/transpiled/react/providers/Breakpoints', () => ({
  ...jest.requireActual('cozy-ui/transpiled/react/providers/Breakpoints'),
  __esModule: true,
  default: jest.fn()
}))

const file = {
  _id: 'pointer',
  mime: 'application/vnd.example.board',
  metadata: { externalId: 'b1' }
}
const boards = { slug: 'boards', href: 'https://boards.example/share' }
const other = { slug: 'other', href: 'https://other.example/share' }
const unavailableText =
  'Sharing is unavailable for the moment. Nothing has been changed.'

const renderDialog = (services, props = {}) => {
  const client = {
    stackClient: {
      fetchJSON: async () => ({
        data: { id: 'share', attributes: { services } }
      })
    }
  }
  const dialog = () => (
    <PointerShareDialog
      file={file}
      ownerSlug="boards"
      onClose={jest.fn()}
      {...props}
    />
  )
  const { rerender } = render(dialog(), {
    wrapper: ({ children }) => (
      <CozyProvider client={client}>
        <CozyTheme>
          <TestI18n>{children}</TestI18n>
        </CozyTheme>
      </CozyProvider>
    )
  })
  return () => rerender(dialog())
}

describe('PointerShareDialog', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(message => {
      if (!String(message).startsWith('Be carful to use `withBreakpoints()`')) {
        throw new Error(String(message))
      }
    })
  })

  afterEach(() => {
    flag.mockImplementation(() => false)
    jest.restoreAllMocks()
  })

  it('opens the owning service, even when it is listed second, and keeps its frame on rotation', async () => {
    useBreakpoints.mockReturnValue({ isMobile: true })
    const rerenderDialog = renderDialog([other, boards])

    const getFrame = () => screen.getByRole('dialog').querySelector('iframe')
    await waitFor(() => expect(getFrame()).toHaveAttribute('src', boards.href))
    const frame = getFrame()

    useBreakpoints.mockReturnValue({ isMobile: false })
    rerenderDialog()
    expect(getFrame()).toBe(frame)
  })

  it('shows sharing as unavailable instead of opening a non-owner service', async () => {
    useBreakpoints.mockReturnValue({ isMobile: false })
    renderDialog([other])

    expect(await screen.findByText(unavailableText)).toBeInTheDocument()
    expect(screen.getByRole('dialog').querySelector('iframe')).toBe(null)
  })

  it('does not open the owner frame with ordinary metadata on a protected pointer', () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    useBreakpoints.mockReturnValue({ isMobile: false })
    renderDialog([boards], {
      file: {
        ...file,
        _type: 'io.cozy.files',
        pointer: { externalId: 'protected-id' }
      }
    })

    expect(screen.getByText(unavailableText)).toBeInTheDocument()
    expect(screen.getByRole('dialog').querySelector('iframe')).toBe(null)
  })

  it('opens the owner frame of a protected pointer with its protected ID, never its ordinary metadata', async () => {
    flag.mockImplementation(name => name === 'drive.docs-v2.enabled')
    useBreakpoints.mockReturnValue({ isMobile: false })
    const create = jest.spyOn(Intents.prototype, 'create')
    renderDialog([boards], {
      file: {
        ...file,
        _type: 'io.cozy.files',
        pointer: { externalId: 'protected-id' }
      },
      externalId: 'protected-id'
    })

    await waitFor(() =>
      expect(
        screen.getByRole('dialog').querySelector('iframe')
      ).toHaveAttribute('src', boards.href)
    )
    expect(create).toHaveBeenCalledWith(
      'SHARE',
      file.mime,
      expect.objectContaining({ externalId: 'protected-id' })
    )
  })

  it('says sharing is unavailable without loading the app when asked to', () => {
    useBreakpoints.mockReturnValue({ isMobile: false })
    renderDialog([boards], { unavailable: true })

    expect(screen.getByText(unavailableText)).toBeInTheDocument()
    expect(screen.getByRole('dialog').querySelector('iframe')).toBe(null)
  })
})
