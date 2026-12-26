import { render, screen } from '@testing-library/react'
import React from 'react'

import { createMockClient } from 'cozy-client'

import { TrashBreadcrumb } from './TrashBreadcrumb'
import AppLike from 'test/components/AppLike'

import { TRASH_DIR_ID } from '@/constants/config'
import enLocale from '@/locales/en.json'

describe('TrashBreadcrumb', () => {
  // https://github.com/linagora/twake-drive/issues/4612
  it('names the Bin as the side menu does', () => {
    render(
      <AppLike client={createMockClient({})}>
        <TrashBreadcrumb currentFolderId={TRASH_DIR_ID} />
      </AppLike>
    )

    expect(screen.getByText(enLocale.Nav.item_trash)).toBeInTheDocument()
  })
})
