import { act, render, screen } from '@testing-library/react'
import React from 'react'

import CozyClient, { CozyProvider } from 'cozy-client'
import flag from 'cozy-flags'

import { usePointerApps } from './usePointerApps'

const boards = {
  _id: 'boards',
  _type: 'io.cozy.apps',
  slug: 'boards',
  pointers: [{ mime: 'application/vnd.example.board', open: '/b/{externalId}' }]
}

const docs = {
  ...boards,
  _id: 'docs',
  slug: 'docsng',
  pointers: [{ mime: 'application/vnd.twake.docs', open: '/d/{externalId}' }]
}
const grist = {
  ...boards,
  _id: 'grist',
  slug: 'gristng',
  pointers: [{ mime: 'application/vnd.twake.grist', open: '/g/{externalId}' }]
}

const CatalogStatus = () => {
  const { apps, loaded, failed } = usePointerApps()
  if (failed) return <span>Unavailable</span>
  if (!loaded) return <span>Loading</span>
  return <span>{apps.map(app => app.slug).join(', ') || 'No apps'}</span>
}

const renderConsumers = client =>
  render(
    <CozyProvider client={client}>
      <CatalogStatus />
      <CatalogStatus />
    </CozyProvider>
  )

describe('usePointerApps', () => {
  beforeEach(() => {
    flag.mockImplementation(key => key === 'drive.docs-v2.enabled')
  })

  afterEach(() => {
    flag.mockImplementation(() => false)
  })

  it('does not request the catalogue when the flag is off', () => {
    flag.mockImplementation(() => false)
    const client = new CozyClient({})
    const transport = jest.spyOn(client, 'requestQuery')

    renderConsumers(client)

    expect(screen.getAllByText('No apps')).toHaveLength(2)
    expect(transport).not.toHaveBeenCalled()
  })

  it('shares a successful catalogue and reuses it on a fresh mount', async () => {
    const client = new CozyClient({})
    const transport = jest.spyOn(client, 'requestQuery').mockResolvedValue({
      data: [{ ...boards, _id: 'bad', slug: 'bad', pointers: {} }, boards]
    })

    const view = renderConsumers(client)
    expect(await screen.findAllByText('boards')).toHaveLength(2)
    view.unmount()
    renderConsumers(client)

    expect(screen.getAllByText('boards')).toHaveLength(2)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('reports a shared catalogue failure without leaving a rejected query for either subscriber', async () => {
    const client = new CozyClient({})
    let rejectRequest
    const response = new Promise((_resolve, reject) => {
      rejectRequest = reject
    })
    const transport = jest
      .spyOn(client, 'requestQuery')
      .mockReturnValue(response)
    const queries = jest.spyOn(client, 'query')

    renderConsumers(client)
    expect(screen.getAllByText('Loading')).toHaveLength(2)
    const settlements = Promise.allSettled(
      queries.mock.results.map(call => call.value)
    )
    await act(async () => {
      rejectRequest(new Error('Catalogue unavailable'))
      await settlements
    })

    expect(screen.getAllByText('Unavailable')).toHaveLength(2)
    expect(transport).toHaveBeenCalledTimes(1)
    expect(
      (await settlements).filter(result => result.status === 'rejected')
    ).toEqual([])
  })

  it.each([
    ['drive.docs-v2.enabled', 'docsng, boards'],
    ['drive.grist-v2.enabled', 'gristng']
  ])(
    'reads the pointers of a kind with its own flag, %s',
    async (enabledFlag, expected) => {
      flag.mockImplementation(key => key === enabledFlag)
      const client = new CozyClient({})
      jest
        .spyOn(client, 'requestQuery')
        .mockResolvedValue({ data: [docs, grist, boards] })

      renderConsumers(client)

      expect(await screen.findAllByText(expected)).toHaveLength(2)
    }
  )
})
