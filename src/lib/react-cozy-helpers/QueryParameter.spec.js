import { generateWebLink } from 'cozy-client'

import getQueryParameter from './QueryParameter'

describe('getQueryParameter', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/')
  })

  it('should decode URI string', () => {
    window.history.replaceState({}, '', '?username=N%C3%B6%C3%A9')
    const { username } = getQueryParameter()

    expect(username).toBe('Nöé')
  })

  it('should keep string with accent unchanged', () => {
    window.history.replaceState({}, '', '?username=N%C3%B6%C3%A9')
    const { username } = getQueryParameter()

    expect(username).toBe('Nöé')
  })

  it('should not modify string with special characters', () => {
    window.history.replaceState(
      {},
      '',
      '?sharecode=eyJ_hbGc%2FiOiJ.S3mJz-B90iu.8D0%23JwCK'
    )
    const { sharecode } = getQueryParameter()

    expect(sharecode).toBe('eyJ_hbGc/iOiJ.S3mJz-B90iu.8D0#JwCK')
  })

  // https://github.com/linagora/twake-drive/issues/4493
  it('should read a public link as cozy-client writes it', () => {
    const { search } = new URL(
      generateWebLink({
        cozyUrl: 'https://alice.cozy.example',
        slug: 'drive',
        subDomainType: 'flat',
        pathname: '/public/',
        searchParams: [
          ['sharecode', 'PNKDPBKLEyyyrxMc'],
          ['username', 'Jean Dupont'],
          ['redirectLink', 'drive#/folder?a=b c']
        ]
      })
    )
    window.history.replaceState({}, '', search)

    expect(getQueryParameter()).toEqual({
      sharecode: 'PNKDPBKLEyyyrxMc',
      username: 'Jean Dupont',
      redirectLink: 'drive#/folder?a=b c'
    })
  })

  // https://github.com/linagora/twake-drive/issues/4493
  it('should still read the other parameters next to a malformed escape', () => {
    window.history.replaceState(
      {},
      '',
      '?sharecode=PNKDPBKLEyyyrxMc&username=b%FF&x=%2'
    )

    expect(getQueryParameter()).toEqual({
      sharecode: 'PNKDPBKLEyyyrxMc',
      username: 'b\uFFFD',
      x: '%2'
    })
  })

  // https://github.com/linagora/twake-drive/issues/4493
  it('should read a parameter without = as true', () => {
    window.history.replaceState({}, '', '?isOnlyOfficeDocShared&username=a')

    expect(getQueryParameter()).toEqual({
      isOnlyOfficeDocShared: 'true',
      username: 'a'
    })
  })
})
