import {
  getUploadReference,
  isReference
} from '@/modules/services/uploadReference'

const CHAT = 'io.cozy.chat.attachments'
const MAIL = 'io.cozy.mails.attachments'

describe('chat attachment references', () => {
  it.each(['$AbC-d_9', '$a', `$${'a'.repeat(255)}`])(
    'accepts the event id %s',
    id => {
      expect(isReference({ type: CHAT, id })).toBe(true)
      expect(getUploadReference({ type: CHAT, id })).toEqual({
        type: CHAT,
        id
      })
    }
  )

  it.each([
    ['a lone $', '$'],
    ['no leading $', 'AbC-d_9'],
    ['an empty id', ''],
    ['a colon (old room version)', '$abc:matrix.org'],
    ['a slash', '$ab/c'],
    ['a plus', '$ab+c'],
    ['an equals sign', '$abc='],
    ['more than 256 characters', `$${'a'.repeat(256)}`],
    ['a $ in the middle', '$ab$c'],
    ['a number', 42]
  ])('refuses %s', (_, id) => {
    expect(isReference({ type: CHAT, id })).toBe(false)
    expect(() => getUploadReference({ type: CHAT, id })).toThrow(
      'Unsupported reference'
    )
  })

  it('keeps each doctype to its own id shape', () => {
    expect(isReference({ type: MAIL, id: '$AbC-d_9' })).toBe(false)
    expect(isReference({ type: CHAT, id: 'a1:e1:b1' })).toBe(false)
    expect(isReference({ type: MAIL, id: 'a1:e1:b1' })).toBe(true)
  })
})
