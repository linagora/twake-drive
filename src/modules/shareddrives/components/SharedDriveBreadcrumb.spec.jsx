import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'

import { SharedDriveBreadcrumb } from './SharedDriveBreadcrumb'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

jest.mock('cozy-client', () => ({
  useQuery: () => ({ data: { description: 'Drive' } })
}))
jest.mock('twake-i18n', () => ({
  useI18n: () => ({ t: key => key })
}))
jest.mock('@/queries', () => ({
  buildSharedDriveIdQuery: () => ({})
}))
jest.mock('@/modules/breadcrumb/hooks/useBreadcrumbPath.jsx', () => ({
  useBreadcrumbPath: () => [{ id: 'root-id', name: 'Drive' }]
}))
jest.mock('@/modules/breadcrumb/components/MobileAwareBreadcrumb', () => ({
  MobileAwareBreadcrumb: ({ path, onBreadcrumbClick }) =>
    path.map(item => (
      <button key={item.id} onClick={() => onBreadcrumbClick(item)}>
        {item.name}
      </button>
    ))
}))

const CurrentPathname = () => (
  <div data-testid="pathname">{useLocation().pathname}</div>
)

describe('SharedDriveBreadcrumb', () => {
  // https://github.com/linagora/twake-drive/issues/4358
  it.each([
    [
      '/sharings/with-me/shareddrive/drive-id/sub-id',
      '/sharings/with-me/shareddrive/drive-id/root-id'
    ],
    [
      '/sharings/by-me/shareddrive/drive-id/sub-id',
      '/sharings/by-me/shareddrive/drive-id/root-id'
    ],
    [
      '/sharings/drives/shareddrive/drive-id/sub-id',
      '/sharings/drives/shareddrive/drive-id/root-id'
    ],
    ['/shareddrive/drive-id/sub-id', '/shareddrive/drive-id/root-id']
  ])('should go from %s to %s on a folder click', (from, to) => {
    render(
      <MemoryRouter future={ROUTER_FUTURE_FLAGS} initialEntries={[from]}>
        <SharedDriveBreadcrumb driveId="drive-id" folderId="sub-id" />
        <CurrentPathname />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Drive' }))

    expect(screen.getByTestId('pathname').textContent).toBe(to)
  })
})
