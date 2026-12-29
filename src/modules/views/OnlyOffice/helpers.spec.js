import flag from 'cozy-flags'

import {
  canOpenPdfWithOnlyOffice,
  isOfficeEnabled,
  showCreateCozyButton
} from '@/modules/views/OnlyOffice/helpers'

jest.mock('cozy-flags')

describe('PDF OnlyOffice support', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('canOpenPdfWithOnlyOffice requires both officeEnabled and drive.onlyoffice.pdf-editing.enabled', () => {
    flag.mockImplementation(
      name => name === 'drive.onlyoffice.pdf-editing.enabled'
    )
    expect(canOpenPdfWithOnlyOffice(true)).toBe(true)
    expect(canOpenPdfWithOnlyOffice(false)).toBe(false)

    flag.mockReturnValue(false)
    expect(canOpenPdfWithOnlyOffice(true)).toBe(false)
    expect(canOpenPdfWithOnlyOffice(false)).toBe(false)
  })

  it('uses the desktop and touch-screen Office flags for PDF availability', () => {
    flag.mockImplementation(name => {
      if (name === 'drive.office.enabled') return true
      if (name === 'drive.office.touchScreen.enabled') return false
      return null
    })

    expect(isOfficeEnabled(true)).toBe(true)
    expect(isOfficeEnabled(false)).toBe(false)
  })
})

describe('showCreateCozyButton', () => {
  const baseProps = {
    isPublic: true,
    isMobile: false,
    isShareNotAdded: true,
    isCozyToCozySharingSynced: false
  }

  it('should show it on a public desktop view where the share is not added yet', () => {
    expect(showCreateCozyButton(baseProps)).toBe(true)
  })

  it('should not show it when not public', () => {
    expect(showCreateCozyButton({ ...baseProps, isPublic: false })).toBe(false)
  })

  it('should not show it on mobile', () => {
    expect(showCreateCozyButton({ ...baseProps, isMobile: true })).toBe(false)
  })

  it('should not show it when the share has already been added', () => {
    expect(showCreateCozyButton({ ...baseProps, isShareNotAdded: false })).toBe(
      false
    )
  })

  it('should not show it once cozy to cozy sharing is synced', () => {
    expect(
      showCreateCozyButton({ ...baseProps, isCozyToCozySharingSynced: true })
    ).toBe(false)
  })
})
