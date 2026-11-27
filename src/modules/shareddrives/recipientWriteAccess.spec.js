import { hasWritableRecipient } from './recipientWriteAccess'

const ready = {
  status: 'ready',
  instance: 'https://bob.example',
  read_only: false
}
const writableSource = {
  sharing_id: 'write',
  member_index: 0,
  read_only: false
}

function check({
  recipients,
  scopes,
  getInstanceUri = () => 'https://bob.example'
}) {
  return hasWritableRecipient({
    recipients,
    fileId: 'file',
    driveId: 'drive',
    sharing: { getSharingById: id => scopes[id] },
    getInstanceUri
  })
}

const recipient = {
  file_id: 'file',
  drive_id: 'drive',
  sources: [writableSource]
}
const scope = { attributes: { active: true, owner: false, members: [ready] } }

it('requires the writable source and its own accepted member', () => {
  expect(check({ recipients: [recipient], scopes: { write: scope } })).toBe(
    true
  )
  const pending = {
    ...scope,
    attributes: {
      ...scope.attributes,
      members: [{ ...ready, status: 'pending' }]
    }
  }
  expect(check({ recipients: [recipient], scopes: { write: pending } })).toBe(
    false
  )
  const merged = {
    ...recipient,
    sources: [
      { sharing_id: 'read', member_index: 0, read_only: true },
      writableSource
    ]
  }
  expect(
    check({ recipients: [merged], scopes: { read: scope, write: pending } })
  ).toBe(false)
  expect(
    check({ recipients: [merged], scopes: { read: pending, write: scope } })
  ).toBe(true)
})

it.each([
  ['wrong file', { ...recipient, file_id: 'other' }, scope],
  ['wrong drive', { ...recipient, drive_id: 'other' }, scope],
  ['missing source', { ...recipient, sources: [] }, scope],
  ['missing sharing', recipient, null],
  [
    'inactive sharing',
    recipient,
    { attributes: { ...scope.attributes, active: false } }
  ],
  [
    'owner sharing',
    recipient,
    { attributes: { ...scope.attributes, owner: true } }
  ],
  [
    'missing member',
    recipient,
    { attributes: { ...scope.attributes, members: [] } }
  ],
  [
    'wrong instance',
    recipient,
    {
      attributes: {
        ...scope.attributes,
        members: [{ ...ready, instance: 'https://other.example' }]
      }
    }
  ],
  [
    'malformed instance',
    recipient,
    {
      attributes: {
        ...scope.attributes,
        members: [{ ...ready, instance: 'not a url' }]
      }
    }
  ],
  [
    'read-only member',
    recipient,
    {
      attributes: {
        ...scope.attributes,
        members: [{ ...ready, read_only: true }]
      }
    }
  ]
])('denies %s', (_, candidate, sharing) => {
  expect(check({ recipients: [candidate], scopes: { write: sharing } })).toBe(
    false
  )
})

it('does not read the instance URI before a recipient matches file and drive', () => {
  const getInstanceUri = () => {
    throw new Error('unexpected URI access')
  }
  expect(
    check({
      recipients: [{ ...recipient, file_id: 'other' }],
      scopes: {},
      getInstanceUri
    })
  ).toBe(false)
})
