import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'

import { useInstanceInfo } from 'cozy-client'
import { makeDiskInfos } from 'cozy-client/dist/models/instance'
import { isFlagshipApp } from 'cozy-device-helper'

import PushBanner from '.'
import { usePushBannerContext } from './PushBannerProvider'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('./QuotaBanner', () => () => <div>QuotaBanner</div>)

jest.mock('../pushClient/Banner', () => () => <div>BannerClient</div>)

jest.mock('cozy-client/dist/models/instance', () => ({
  makeDiskInfos: jest.fn()
}))

jest.mock('cozy-client', () => ({
  ...jest.requireActual('cozy-client'),
  useInstanceInfo: jest.fn(() => ({
    isLoaded: true
  }))
}))

jest.mock('./PushBannerProvider', () => ({
  usePushBannerContext: jest.fn(() => ({
    bannerDismissed: {}
  }))
}))

jest.mock('cozy-device-helper', () => ({
  isFlagshipApp: jest.fn(() => false)
}))

function renderAt(pathname = '/folder') {
  return render(
    <MemoryRouter future={ROUTER_FUTURE_FLAGS} initialEntries={[pathname]}>
      <PushBanner />
    </MemoryRouter>
  )
}

describe('PushBanner', () => {
  const setup = (percentUsage = 50, dismissed = false, pathname) => {
    usePushBannerContext.mockReturnValue({
      bannerDismissed: {
        quota: dismissed
      }
    })
    makeDiskInfos.mockReturnValue({
      percentUsage
    })
    return renderAt(pathname)
  }

  describe('BannerClient', () => {
    it('should hide client banner on flagship app', () => {
      isFlagshipApp.mockReturnValue(true)
      const { container } = setup()
      expect(container).toBeEmptyDOMElement()
    })

    it('should hide client banner in the embedded space', () => {
      isFlagshipApp.mockReturnValue(false)
      const { container } = setup(
        50,
        false,
        '/embed/sharings/drive-id/folder-id'
      )
      expect(container).toBeEmptyDOMElement()
    })
  })

  it('should hide banner when the instance information is not loaded', () => {
    useInstanceInfo.mockReturnValue({
      isLoaded: false
    })
    const { container } = renderAt()
    expect(container).toBeEmptyDOMElement()
  })
})
