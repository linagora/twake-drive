import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { Outlet, Route, Routes, useLocation } from 'react-router-dom'

import CozyClient from 'cozy-client'
import CozyStackClient from 'cozy-stack-client'

import { MovePublicFilesView } from './MovePublicFilesView'
import AppLike from 'test/components/AppLike'

const FOLDER_ID = 'shared-folder'
const FOLDER = {
  id: FOLDER_ID,
  type: 'io.cozy.files',
  attributes: { type: 'directory', name: 'Team documents' }
}
const MINUTES = {
  id: 'minutes',
  type: 'io.cozy.files',
  attributes: { type: 'file', name: 'Minutes.txt', dir_id: FOLDER_ID }
}

const PublicFolder = () => {
  const { state } = useLocation()
  return (
    <>
      <p>{state?.refresh ? 'Folder to fetch again' : 'Folder'}</p>
      <Outlet />
    </>
  )
}

describe('MovePublicFilesView when the move cannot be prepared', () => {
  const setup = answers => {
    const stackClient = new CozyStackClient({ uri: 'https://alice.example' })
    jest
      .spyOn(stackClient, 'fetchJSON')
      .mockImplementation(async (_method, path) => {
        const [, fileId] = path.match(/^\/files\/([^/?]+)/) ?? []
        return fileId ? answers[fileId]() : { rows: [] }
      })
    const client = new CozyClient({ stackClient })
    // useQuery leaves the rejection of a refused query unhandled, which fails
    // the test although the store holds the failure.
    const query = client.query.bind(client)
    jest
      .spyOn(client, 'query')
      .mockImplementation((...args) => query(...args).catch(() => null))
    window.history.replaceState(
      { usr: { fileIds: ['minutes', 'budget'] } },
      '',
      `#/folder/${FOLDER_ID}/move`
    )
    render(
      <AppLike client={client}>
        <Routes>
          <Route path="folder/:folderId" element={<PublicFolder />}>
            <Route path="move" element={<MovePublicFilesView />} />
          </Route>
        </Routes>
      </AppLike>
    )
  }

  const expectReturnToFolder = async () => {
    expect(
      await screen.findByText(
        'Something went wrong while moving these elements, please try again later.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText('Folder to fetch again')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBe(null)
    expect(window.location.hash).toBe(`#/folder/${FOLDER_ID}`)
  }

  it('waits for the files, then returns to the folder when one is refused', async () => {
    let refuseBudget
    const budget = new Promise((_resolve, reject) => {
      refuseBudget = () => reject(new Error('Forbidden'))
    })
    setup({
      [FOLDER_ID]: async () => ({ data: FOLDER }),
      minutes: async () => ({ data: MINUTES }),
      budget: () => budget
    })

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBe(null)

    await act(async () => refuseBudget())

    await expectReturnToFolder()
  })

  it('returns to the folder when the folder itself is refused', async () => {
    setup({
      [FOLDER_ID]: async () => {
        throw new Error('Forbidden')
      },
      minutes: async () => ({ data: MINUTES }),
      budget: async () => ({ data: { ...MINUTES, id: 'budget' } })
    })

    await expectReturnToFolder()
  })
})
