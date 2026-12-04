import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'

import { CozyProvider, createMockClient } from 'cozy-client'
import AlertProvider from 'cozy-ui/transpiled/react/providers/Alert'
import { BreakpointsProvider } from 'cozy-ui/transpiled/react/providers/Breakpoints'
import { I18n } from 'twake-i18n'

import Embeder from './Embeder'

import en from '@/locales/en.json'

jest.mock('@/lib/pdfjsWorker', () => ({}))
jest.mock('@/modules/views/OnlyOffice/helpers', () => ({
  ...jest.requireActual('@/modules/views/OnlyOffice/helpers'),
  isOfficeEnabled: isDesktop => isDesktop
}))
jest.mock('@/modules/views/OnlyOffice', () => ({ isInIntent, onIntentEnd }) => (
  <button type="button" onClick={onIntentEnd}>
    {isInIntent ? 'Editor in the intent' : 'Editor'}
  </button>
))

const officeFile = {
  _id: 'file-1',
  id: 'file-1',
  _type: 'io.cozy.files',
  type: 'file',
  name: 'Report.docx',
  class: 'text',
  mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  path: '/Report.docx'
}

const setup = ({ data, file = officeFile, onReadyToUse = jest.fn() }) => {
  const service = { getData: () => data, terminate: jest.fn() }
  const client = createMockClient({
    clientOptions: { uri: 'https://alice.cozy.example' }
  })
  client.fetchQueryAndGetFromState = jest.fn().mockResolvedValue({ data: file })
  window.location.hash = '#/'
  render(
    <CozyProvider client={client}>
      <BreakpointsProvider>
        <I18n lang="en" dictRequire={() => en}>
          <AlertProvider>
            <Embeder service={service} onReadyToUse={onReadyToUse} />
          </AlertProvider>
        </I18n>
      </BreakpointsProvider>
    </CozyProvider>
  )
  return { service }
}

describe('Embeder', () => {
  it.each([
    ['of the Drive', undefined, '#/onlyoffice/file-1'],
    ['with a driveId', 'drive-1', '#/onlyoffice/drive-1/file-1']
  ])(
    'opens an Office file %s in the editor, which ends the intent',
    async (_, driveId, hash) => {
      const { service } = setup({
        data: { id: 'file-1' },
        file: { ...officeFile, driveId }
      })

      const editor = await screen.findByText('Editor in the intent')
      expect(window.location.hash).toBe(hash)
      fireEvent.click(editor)

      expect(service.terminate).toHaveBeenCalledWith()
    }
  )

  it('keeps the editor when the frame gets narrower than a desktop', async () => {
    const { innerWidth } = window
    setup({ data: { id: 'file-1' } })
    await screen.findByText('Editor in the intent')

    window.innerWidth = 500
    fireEvent(window, new Event('resize'))

    // The resize handler of cozy-ui is throttled
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(screen.getByText('Editor in the intent')).toBeInTheDocument()
    window.innerWidth = innerWidth
  })

  it.each([[{}], [null]])('shows an error for the data %p', async data => {
    const onReadyToUse = jest.fn()
    setup({ data, onReadyToUse })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong when opening the file.'
    )
    expect(onReadyToUse).toHaveBeenCalledTimes(1)
  })
})
