import {
  collaboratorsFromPeers,
  colorFromSessionId,
  isCollabMessage,
  makeSessionId,
  prunePeers,
  readPointer,
  shouldRespondToHello,
  unwrapMessage
} from './collabProtocol'

describe('collabProtocol', () => {
  describe('makeSessionId', () => {
    it('produces distinct ids', () => {
      expect(makeSessionId()).not.toBe(makeSessionId())
    })
  })

  describe('colorFromSessionId', () => {
    it('is deterministic for a given id', () => {
      expect(colorFromSessionId('peer-1')).toEqual(colorFromSessionId('peer-1'))
    })

    it('returns a background and stroke', () => {
      const color = colorFromSessionId('peer-1')
      expect(color.background).toMatch(/^hsl\(/)
      expect(color.stroke).toMatch(/^hsl\(/)
    })
  })

  describe('unwrapMessage', () => {
    it('unwraps the message nested under .data', () => {
      const message = { senderId: 'a', type: 'SCENE_UPDATE' }
      expect(unwrapMessage({ data: message, _type: 'doctype' })).toBe(message)
    })

    it('falls back to the doc itself when there is no .data', () => {
      const message = { senderId: 'a', type: 'SCENE_UPDATE' }
      expect(unwrapMessage(message)).toBe(message)
    })

    it('returns null for an empty doc', () => {
      expect(unwrapMessage(null)).toBe(null)
    })
  })

  describe('isCollabMessage', () => {
    it('accepts a well-formed message', () => {
      expect(
        isCollabMessage({ senderId: 'peer-1', type: 'SCENE_UPDATE' })
      ).toBe(true)
    })

    it('rejects a null or non-object payload', () => {
      expect(isCollabMessage(null)).toBe(false)
    })

    it('rejects a message without a string sender id', () => {
      expect(isCollabMessage({ type: 'PRESENCE_PING' })).toBe(false)
      expect(isCollabMessage({ senderId: 42, type: 'PRESENCE_PING' })).toBe(
        false
      )
    })

    it('rejects an unknown message type', () => {
      expect(isCollabMessage({ senderId: 'peer-1', type: 'SOMETHING' })).toBe(
        false
      )
      expect(isCollabMessage({ senderId: 'peer-1' })).toBe(false)
    })
  })

  describe('shouldRespondToHello', () => {
    it('lets the lone existing peer answer a newcomer', () => {
      expect(shouldRespondToHello('a', [], 'b')).toBe(true)
    })

    it('lets only the smallest existing id answer', () => {
      expect(shouldRespondToHello('a', ['c'], 'b')).toBe(true)
      expect(shouldRespondToHello('c', ['a'], 'b')).toBe(false)
    })

    it('never answers its own HELLO', () => {
      // The newcomer sees only itself among existing peers, so it stays silent.
      expect(shouldRespondToHello('b', [], 'b')).toBe(false)
    })
  })

  describe('prunePeers', () => {
    const peers = new Map([
      ['fresh', { lastSeen: 1000 }],
      ['stale', { lastSeen: 100 }]
    ])

    it('drops peers past the TTL and flags the change', () => {
      const result = prunePeers(peers, 1000, 500)
      expect([...result.peers.keys()]).toEqual(['fresh'])
      expect(result.changed).toBe(true)
    })

    it('keeps everyone and reports no change when all are fresh', () => {
      const result = prunePeers(peers, 1000, 5000)
      expect(result.peers.size).toBe(2)
      expect(result.changed).toBe(false)
    })
  })

  describe('readPointer', () => {
    it.each([undefined, null, {}])('tolerates an absent source %p', source => {
      expect(readPointer(source)).toStrictEqual({
        pointer: undefined,
        button: undefined
      })
    })

    it.each([
      undefined,
      null,
      'x',
      [1, 2],
      {},
      { x: 1 },
      { y: 1 },
      { x: null, y: 1 },
      { x: 1, y: null },
      { x: '1', y: 2 },
      { x: 1, y: '2' },
      { x: NaN, y: 1 },
      { x: 1, y: NaN },
      { x: Infinity, y: 1 },
      { x: 1, y: Infinity },
      { x: -Infinity, y: 1 },
      { x: 1, y: -Infinity }
    ])('drops a malformed pointer %p while keeping a valid button', pointer => {
      expect(readPointer({ pointer, button: 'up' })).toStrictEqual({
        pointer: undefined,
        button: 'up'
      })
    })

    it.each(['down', 'up'])('keeps a valid pointer and button %s', button => {
      expect(readPointer({ pointer: { x: 1, y: -2 }, button })).toStrictEqual({
        pointer: { x: 1, y: -2 },
        button
      })
    })

    it.each([undefined, null, '', 'move', 1, true, {}])(
      'drops an invalid button %p while keeping a valid pointer',
      button => {
        expect(readPointer({ pointer: { x: 0, y: 0.5 }, button })).toStrictEqual({
          pointer: { x: 0, y: 0.5 },
          button: undefined
        })
      }
    )

    it('copies only the coordinates of a valid pointer', () => {
      const pointer = { x: 1, y: 2, renderCursor: false }
      const result = readPointer({ pointer })

      expect(result.pointer).toStrictEqual({ x: 1, y: 2 })
      expect(result.pointer).not.toBe(pointer)
      expect(pointer).toStrictEqual({ x: 1, y: 2, renderCursor: false })
    })
  })

  describe('collaboratorsFromPeers', () => {
    it('projects peers onto the Excalidraw collaborator shape', () => {
      const peers = new Map([
        [
          'peer-1',
          {
            username: 'Alice',
            color: { background: '#fff', stroke: '#000' },
            pointer: { x: 1, y: 2 },
            button: 'down'
          }
        ]
      ])

      const collaborators = collaboratorsFromPeers(peers)

      expect(collaborators.get('peer-1')).toEqual({
        id: 'peer-1',
        socketId: 'peer-1',
        username: 'Alice',
        color: { background: '#fff', stroke: '#000' },
        pointer: { x: 1, y: 2 },
        button: 'down'
      })
    })
  })
})
