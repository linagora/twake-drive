import { render, screen, waitFor } from '@testing-library/react'
import React, { useEffect } from 'react'

import { createMockClient } from 'cozy-client'
import { CozyProvider } from 'cozy-client'
import SharingProvider, { useSharingContext } from 'cozy-sharing'

import DeferredSharingProvider from './DeferredSharingProvider'

const setupClient = () => {
  const client = createMockClient({})
  client.getStackClient = () => ({ uri: 'https://alice.cozy.example' })
  client.getInstanceOptions = () => ({ subdomain: 'nested' })
  return client
}

// Records every value the children see, and their mounts
const makeProbe = () => {
  const values = []
  let mounts = 0
  const Probe = () => {
    const value = useSharingContext()
    values.push(value)
    useEffect(() => {
      mounts += 1
    }, [])
    return <span>{value.allLoaded ? 'loaded' : 'loading'}</span>
  }
  return { Probe, values, mounts: () => mounts }
}

const renderWith = (Provider, client, Probe) =>
  render(
    <CozyProvider client={client}>
      <Provider doctype="io.cozy.files" documentType="Files">
        <Probe />
      </Provider>
    </CozyProvider>
  )

// SharingProvider without sharings to load: it stays on its initial state
const neverLoaded = client => {
  client.collection = () => ({
    findByDoctype: () => new Promise(() => {}),
    findLinksByDoctype: () => new Promise(() => {}),
    findApps: () => new Promise(() => {}),
    all: () => new Promise(() => {})
  })
  client.plugins = { realtime: { subscribe: () => {}, unsubscribe: () => {} } }
}

describe('DeferredSharingProvider', () => {
  it('gives the children the value SharingProvider gives before its sharings load', async () => {
    const realClient = setupClient()
    neverLoaded(realClient)
    const real = makeProbe()
    renderWith(SharingProvider, realClient, real.Probe)
    const expected = real.values[0]

    const client = setupClient()
    neverLoaded(client)
    const deferred = makeProbe()
    renderWith(DeferredSharingProvider, client, deferred.Probe)
    const initial = deferred.values[0]

    expect(Object.keys(initial).sort()).toEqual(Object.keys(expected).sort())
    for (const [key, value] of Object.entries(expected)) {
      if (typeof value !== 'function') {
        expect([key, initial[key]]).toEqual([key, value])
      }
    }
    for (const docId of ['doc-id', '/a/b']) {
      for (const name of Object.keys(expected)) {
        if (typeof expected[name] !== 'function') continue
        if (!name.match(/^(is|can|get|has)/)) continue
        expect([name, initial[name](docId)]).toEqual([
          name,
          expected[name](docId)
        ])
      }
      expect(initial.hasWriteAccess(docId, 'drive-id')).toBe(
        expected.hasWriteAccess(docId, 'drive-id')
      )
    }
    const document = { _id: 'doc-id', driveId: 'drive-id' }
    expect(initial.getFederatedShareLink(document)).toBe(
      expected.getFederatedShareLink(document)
    )
    await waitFor(() =>
      expect(deferred.values[deferred.values.length - 1]).not.toBe(initial)
    )
  })

  it('then gives SharingProvider own value, without mounting the children again, and its actions wait for it', async () => {
    const client = setupClient()
    neverLoaded(client)
    const deferred = makeProbe()
    renderWith(DeferredSharingProvider, client, deferred.Probe)
    const early = deferred.values[0]
    const shared = early.refresh()

    await waitFor(() =>
      expect(deferred.values[deferred.values.length - 1]).not.toBe(early)
    )
    const realValue = deferred.values[deferred.values.length - 1]
    expect(realValue.refresh).not.toBe(early.refresh)
    expect(deferred.mounts()).toBe(1)
    expect(screen.getByText('loading')).toBeInTheDocument()
    expect(shared).toBeInstanceOf(Promise)
  })
})
