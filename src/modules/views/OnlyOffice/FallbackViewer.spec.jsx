import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient, useQuery } from 'cozy-client'

import AppLike from 'test/components/AppLike'
import { officeDoc } from 'test/data'

import FallbackViewer from '@/modules/views/OnlyOffice/FallbackViewer'
import { OnlyOfficeContext } from '@/modules/views/OnlyOffice/OnlyOfficeProvider'

jest.mock('cozy-client/dist/hooks/useQuery', () => jest.fn())
jest.mock('cozy-viewer', () => ({
  ...jest.requireActual('cozy-viewer'),
  __esModule: true,
  default: ({ files }) => <p>Viewing {files[0].name}</p>
}))

describe('FallbackViewer', () => {
  // A file of a received drive only exists under that drive, never in the
  // personal one.
  it.each([
    [undefined, `io.cozy.files/${officeDoc.id}`],
    ['received-drive', `io.cozy.files/received-drive/${officeDoc.id}`]
  ])('shows the file of the drive %s', (driveId, storedAs) => {
    useQuery.mockImplementation((definition, { as }) =>
      as === storedAs
        ? { data: officeDoc, fetchStatus: 'loaded' }
        : { data: null, fetchStatus: 'failed' }
    )

    render(
      <AppLike client={createMockClient({})}>
        <OnlyOfficeContext.Provider value={{ fileId: officeDoc.id, driveId }}>
          <FallbackViewer />
        </OnlyOfficeContext.Provider>
      </AppLike>
    )

    expect(screen.getByText(`Viewing ${officeDoc.name}`)).toBeInTheDocument()
  })
})
