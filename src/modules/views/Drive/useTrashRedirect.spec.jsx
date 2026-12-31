import { render } from '@testing-library/react'
import React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import { useTrashRedirect } from './useTrashRedirect'

import { ROUTER_FUTURE_FLAGS } from '@/constants/config'

const trashed = { id: 'trashed-id', path: '/.cozy_trash/Projects' }

// The hook lives in the Drive folder route, so leaving that route unmounts it
const renderAt = (route, folder) => {
  let location
  const DriveFolder = () => {
    useTrashRedirect(folder)
    return null
  }
  const LocationProbe = () => {
    location = useLocation()
    return null
  }

  render(
    <MemoryRouter future={ROUTER_FUTURE_FLAGS} initialEntries={[route]}>
      <Routes>
        <Route path="folder/:folderId/*" element={<DriveFolder />} />
        <Route path="*" element={null} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>
  )

  return location.pathname + location.search
}

describe('useTrashRedirect', () => {
  it('opens a trashed folder in the trash', () => {
    expect(renderAt('/folder/trashed-id', trashed)).toBe('/trash/trashed-id')
  })

  // https://github.com/linagora/twake-drive/issues/4718
  it.each([
    [
      '/folder/trashed-id/file/file-id?from=mail',
      '/trash/trashed-id/file/file-id?from=mail'
    ],
    [
      '/folder/trashed-id/file/file-id/revision',
      '/trash/trashed-id/file/file-id/revision'
    ]
  ])('keeps the opened file of %s', (route, expected) => {
    expect(renderAt(route, trashed)).toBe(expected)
  })

  it('drops an ending that the trash has no route for', () => {
    expect(renderAt('/folder/trashed-id/file/file-id/share', trashed)).toBe(
      '/trash/trashed-id'
    )
  })

  it('keeps a live folder whose name starts like the trash in the drive', () => {
    expect(
      renderAt('/folder/live-id/file/file-id', {
        id: 'live-id',
        path: '/.cozy_trash_backup'
      })
    ).toBe('/folder/live-id/file/file-id')
  })
})
