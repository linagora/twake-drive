import {
  FileTypeFiles,
  FileTypeSheet,
  FileTypeText
} from '@linagora/twake-icons'
import flag from 'cozy-flags'

import getMimeTypeIcon from './getMimeTypeIcon'

import IconDocs from '@/assets/icons/icon-docs.svg'
import IconGrist from '@/assets/icons/icon-grist.svg'

jest.mock('cozy-flags', () => {
  const flags = {}
  const flag = jest.fn((name, value) => {
    if (value !== undefined) {
      flags[name] = value
    }
    return flags[name] ?? null
  })
  return { __esModule: true, default: flag }
})
jest.mock('@/assets/icons/icon-twake-docs.svg', () => 'icon-twake-docs')

describe('getMimeTypeIcon', () => {
  it.each([
    ['contact.vcf', 'text/vcard', FileTypeFiles],
    ['CONTACTS.VCF', 'text/x-vcard', FileTypeFiles],
    ['contact.vcf', 'application/octet-stream', FileTypeFiles],
    ['event.ics', 'text/calendar', FileTypeFiles],
    ['notes.txt', 'text/plain', FileTypeText],
    ['readme.md', 'text/markdown', FileTypeText],
    ['letter.rtf', 'text/rtf', FileTypeText],
    ['budget.csv', 'text/csv', FileTypeText],
    [
      'report.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      FileTypeText
    ],
    [
      'budget.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      FileTypeSheet
    ]
  ])('returns the right icon for %s (%s)', (name, mime, icon) => {
    expect(getMimeTypeIcon(false, name, mime)).toBe(icon)
  })

  it.each([
    [true, 'icon-twake-docs'],
    [null, IconDocs]
  ])(
    'shows a Docs document with drive.docs-v2.enabled %s as %s',
    (enabled, icon) => {
      flag('drive.docs-v2.enabled', enabled)
      expect(
        getMimeTypeIcon(false, 'Plan.docs-note', 'application/vnd.twake.docs')
      ).toBe(icon)
    }
  )

  it.each([
    [true, IconGrist],
    [null, FileTypeFiles]
  ])(
    'shows a Grist document with drive.grist-v2.enabled %s as its own icon or the generic one',
    (enabled, icon) => {
      flag('drive.docs-v2.enabled', true)
      flag('drive.grist-v2.enabled', enabled)
      expect(
        getMimeTypeIcon(false, 'Budget.grist', 'application/vnd.twake.grist')
      ).toBe(icon)
    }
  )
})
