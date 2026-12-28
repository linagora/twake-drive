import { initTranslation } from 'twake-i18n'

import { getDriveI18n, loadLocales, supportedLocales } from '.'

const dictionaries = {
  en: { greeting: 'Hello' },
  fr: { greeting: 'Bonjour' }
}

function makeLocaleLoader() {
  return jest.fn(locale => Promise.resolve(dictionaries[locale]))
}

describe('loadLocales', () => {
  it('loads only the current locale and the English fallback', async () => {
    const loadLocale = makeLocaleLoader()

    const requireLocale = await loadLocales('fr', loadLocale)

    expect(loadLocale).toHaveBeenCalledTimes(2)
    expect(loadLocale).toHaveBeenNthCalledWith(1, 'en')
    expect(loadLocale).toHaveBeenNthCalledWith(2, 'fr')
    expect(requireLocale('fr')).toEqual(dictionaries.fr)
    expect(requireLocale('en')).toEqual(dictionaries.en)
  })

  it.each(supportedLocales)(
    'renders the %s locale with English fallback',
    async locale => {
      const loadLocale = localeCode =>
        Promise.resolve(require(`@/locales/${localeCode}.json`))
      const requireLocale = await loadLocales(locale, loadLocale)
      const translation = initTranslation(locale, requireLocale)

      expect(translation.t('Nav.item_drive')).not.toBe('Nav.item_drive')
    }
  )

  it.each(supportedLocales.filter(locale => locale !== 'en'))(
    'translates the Favorites nav item and tab title in the %s locale',
    async locale => {
      const loadLocale = localeCode =>
        Promise.resolve(require(`@/locales/${localeCode}.json`))
      const requireLocale = await loadLocales(locale, loadLocale)
      const translation = initTranslation(locale, requireLocale)
      const englishFavorites =
        require('@/locales/en.json').breadcrumb.title_favorites

      expect(translation.t('Nav.item_favorites')).not.toBe(englishFavorites)
      expect(translation.t('breadcrumb.title_favorites')).not.toBe(
        englishFavorites
      )
    }
  )

  it('uses English when the current locale cannot be loaded', async () => {
    const loadLocale = jest.fn(locale =>
      locale === 'en'
        ? Promise.resolve(dictionaries.en)
        : Promise.reject(new Error('locale unavailable'))
    )

    const requireLocale = await loadLocales('fr', loadLocale)

    expect(requireLocale('fr')).toEqual(dictionaries.en)
  })

  it('resolves when the English fallback cannot be loaded', async () => {
    const loadLocale = jest.fn(locale =>
      locale === 'en'
        ? Promise.reject(new Error('locale unavailable'))
        : Promise.resolve(dictionaries[locale])
    )

    const requireLocale = await loadLocales('fr', loadLocale)

    expect(requireLocale('fr')).toEqual(dictionaries.fr)
    expect(requireLocale('en')).toEqual({})
  })

  it('resolves when English is the current locale and cannot be loaded', async () => {
    const loadLocale = jest.fn(() =>
      Promise.reject(new Error('locale unavailable'))
    )

    const requireLocale = await loadLocales('en', loadLocale)

    expect(requireLocale('en')).toEqual({})
  })

  it('loads English only once when it is the current locale', async () => {
    const loadLocale = makeLocaleLoader()

    const requireLocale = await loadLocales('en', loadLocale)

    expect(loadLocale).toHaveBeenCalledTimes(1)
    expect(loadLocale).toHaveBeenCalledWith('en')
    expect(requireLocale('en')).toEqual(dictionaries.en)
  })
})

describe('getDriveI18n', () => {
  afterEach(() => {
    delete window.I18N_OVERRIDES
  })

  it('translates in the loaded locale with the wording of the deployment', async () => {
    window.I18N_OVERRIDES = { fr: { greeting: 'Salut' } }
    await loadLocales('fr', makeLocaleLoader())

    const { t, lang } = getDriveI18n()

    expect(lang).toBe('fr')
    expect(t('greeting')).toBe('Salut')
  })
})
