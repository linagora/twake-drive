import CozyClient, { DataProxyLink, StackLink } from 'cozy-client'

import { saveMailChanges } from './helpers'

jest.mock('@/lib/logger', () => ({ error: jest.fn(), warn: jest.fn() }))

const mail = {
  frequency: 'instant',
  events: { 'drive.item.opened': true, 'drive.file.updated': false }
}

const makeFakeClient = () => {
  const makePreferences = (rev, newMail) => ({
    _id: 'io.cozy.settings.notifications',
    _type: 'io.cozy.settings',
    _rev: String(rev),
    mail: newMail
  })

  let stored = makePreferences(1, mail)
  let remote = stored

  return {
    getRemoteMail: () => remote.mail,
    saveFromElsewhere: newMail => {
      remote = makePreferences(Number(remote._rev) + 1, newMail)
    },
    getDocumentFromState: () => stored,
    query: jest.fn(async () => {
      stored = remote
    }),
    save: jest.fn(async preferences => {
      const isStale = preferences._rev !== remote._rev
      await Promise.resolve()
      if (isStale) throw new Error('Conflict')
      remote = makePreferences(Number(remote._rev) + 1, preferences.mail)
      stored = remote
    })
  }
}

describe('saveMailChanges', () => {
  it('should save quick changes one at a time, each on the last revision', async () => {
    const client = makeFakeClient()

    const results = await Promise.all([
      saveMailChanges(client, { frequency: 'daily' }),
      saveMailChanges(client, { events: { 'drive.file.updated': true } }),
      saveMailChanges(client, { events: { 'drive.item.opened': false } })
    ])

    expect(results).toEqual([true, true, true])
    expect(client.save.mock.calls.map(([{ _rev }]) => _rev)).toEqual([
      '1',
      '2',
      '3'
    ])
    expect(client.getRemoteMail()).toEqual({
      frequency: 'daily',
      events: { 'drive.item.opened': false, 'drive.file.updated': true }
    })
  })

  it('should give up a change on a stale revision, then save the next one on the reloaded preferences', async () => {
    const client = makeFakeClient()
    client.saveFromElsewhere({ ...mail, frequency: 'weekly' })

    const results = await Promise.all([
      saveMailChanges(client, { events: { 'drive.item.opened': false } }),
      saveMailChanges(client, { events: { 'drive.file.updated': true } })
    ])

    expect(results).toEqual([false, true])
    expect(client.getRemoteMail()).toEqual({
      frequency: 'weekly',
      events: { 'drive.item.opened': true, 'drive.file.updated': true }
    })
  })

  it('should still save the next change when the preferences cannot be reloaded', async () => {
    const client = makeFakeClient()
    client.save.mockRejectedValueOnce(new Error('Offline'))
    client.query.mockRejectedValueOnce(new Error('Offline'))

    const results = await Promise.all([
      saveMailChanges(client, { frequency: 'daily' }),
      saveMailChanges(client, { frequency: 'weekly' })
    ])

    expect(results).toEqual([false, true])
    expect(client.getRemoteMail().frequency).toBe('weekly')
  })
  it('should fail at once offline, without waiting for the data proxy', async () => {
    const client = new CozyClient({
      uri: 'http://alice.example.com',
      links: [
        new StackLink({ platform: { isOnline: async () => false } }),
        new DataProxyLink()
      ]
    })
    client.setData({
      'io.cozy.settings': [
        {
          _id: 'io.cozy.settings.notifications',
          _type: 'io.cozy.settings',
          _rev: '1',
          mail
        }
      ]
    })
    const fetchJSON = jest
      .spyOn(client.getStackClient(), 'fetchJSON')
      .mockRejectedValue(new Error('Offline'))

    const isSaved = await saveMailChanges(client, { frequency: 'daily' })

    expect(isSaved).toBe(false)
    expect(fetchJSON.mock.calls.map(([method]) => method)).toEqual([
      'PUT',
      'GET'
    ])
  })
})
