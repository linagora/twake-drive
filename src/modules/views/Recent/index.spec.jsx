import { render, fireEvent, act, within } from '@testing-library/react'
import React from 'react'

import { useSharingContext } from 'cozy-sharing'
import { VirtuosoMockContext } from 'cozy-ui/transpiled/react/Table/Virtualized'

import { generateFileFixtures, removeNonASCII } from '../testUtils'
import RecentViewWithProvider from './index'
import AppLike from 'test/components/AppLike'
import { setupStoreAndClient } from 'test/setup'

const mockNavigate = jest.fn()

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate
}))

jest.mock('components/pushClient', () => ({
  isMacOS: jest.fn(() => false),
  isIOS: jest.fn(() => false),
  isLinux: jest.fn(() => false),
  isAndroid: jest.fn(() => false)
}))
jest.mock('components/pushClient/Banner', () => () => <div>Banner</div>)
jest.mock('cozy-client/dist/hooks/useQuery', () =>
  jest.fn(() => ({
    fetchStatus: '',
    data: []
  }))
)
jest.mock('components/useHead', () => jest.fn())
jest.mock('cozy-sharing', () => ({
  __esModule: true,
  ...jest.requireActual('cozy-sharing'),
  useSharingContext: jest.fn()
}))

jest.mock('cozy-dataproxy-lib', () => ({
  useDataProxy: jest.fn()
}))

const mockUseDataProxy = require('cozy-dataproxy-lib').useDataProxy

useSharingContext.mockReturnValue({ byDocId: [] })

const setup = ({ nbFiles, path, dir_id, updated_at }) => {
  const { store, client } = setupStoreAndClient()

  client.plugins.realtime = {
    subscribe: jest.fn(),
    unsubscribe: jest.fn()
  }
  client.query = jest.fn().mockReturnValue({ data: [] })
  client.stackClient.fetchJSON = jest
    .fn()
    .mockReturnValue({ data: [], rows: [] })

  const filesFixture = generateFileFixtures({
    nbFiles,
    path,
    dir_id,
    updated_at
  })

  const filesWithPath = filesFixture.map(f => ({
    ...f,
    displayedPath: path
  }))

  // Mock useDataProxy to return a dataProxy object
  mockUseDataProxy.mockReturnValue({
    dataProxyServicesAvailable: true,
    recents: jest.fn().mockResolvedValue(filesWithPath)
  })

  const rendered = render(
    <AppLike client={client} store={store}>
      <VirtuosoMockContext.Provider
        value={{ viewportHeight: 400, itemHeight: 48 }}
      >
        <RecentViewWithProvider />
      </VirtuosoMockContext.Provider>
    </AppLike>
  )
  return { ...rendered, client }
}

describe('Recent View', () => {
  it('tests the recent view', async () => {
    // TODO : Remove nested <a> on File when withFilePath is true
    jest.spyOn(console, 'error').mockImplementation()
    // TODO : Fix https://github.com/cozy/cozy-drive/issues/2913)
    jest.spyOn(console, 'warn').mockImplementation()
    const nbFiles = 2
    const path = '/test'
    const dir_id = '123'
    const updated_at = '2020-05-14T10:33:31.365224+02:00'

    const { getByTitle, getByText } = setup({
      nbFiles,
      path,
      dir_id,
      updated_at
    })
    const sleep = duration =>
      new Promise(resolve => setTimeout(resolve, duration))
    await act(async () => {
      await sleep(100)
    })
    const fileRow0 = getByTitle('foobar0.pdf').closest('tr')
    expect(fileRow0.querySelector('time').dateTime).toEqual(updated_at)
    const linkElement0 = fileRow0.querySelector('.fil-file-path')
    expect(removeNonASCII(linkElement0.textContent)).toEqual(path)
    expect(linkElement0.href.endsWith(`#/folder/${dir_id}`)).toBe(true)

    const fileRow1 = getByTitle('foobar1.pdf').closest('tr')
    expect(
      removeNonASCII(fileRow1.querySelector('.fil-file-path').textContent)
    ).toEqual(path)

    fireEvent.click(within(fileRow0).getByRole('button', { name: 'More' }))
    fireEvent.click(getByText('History'))
    expect(mockNavigate).toHaveBeenCalledWith('/file/file-foobar0/revision')
  })
})
