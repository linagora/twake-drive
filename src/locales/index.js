import { initFormat, loadRegisteredLocales } from 'twake-i18n'

import { makePolyglot } from '@/lib/i18nOverrides'

const FALLBACK_LOCALE = 'en'

export const supportedLocales = [
  'ar',
  'de',
  'en',
  'es',
  'fr',
  'it',
  'ja',
  'ko',
  'nl',
  'nl_NL',
  'pl',
  'ru',
  'vi',
  'zh_CN',
  'zh_TW'
]

// Each locale is its own async chunk: never require a locale file
// synchronously, or every locale ends up in the initial bundle again.
// The chunk name lets rsbuild.config.mjs preload it from the HTML.
async function importLocale(locale) {
  const localeModule = await import(
    /* webpackChunkName: "locale-[request]" */ `./${locale}.json`
  )
  return localeModule.default ?? localeModule
}

let loadedLocale = FALLBACK_LOCALE
let loadedDictRequire = () => ({})

/**
 * Loads the current locale and the English fallback.
 *
 * @param {string} locale - The locale to load (e.g. `'fr'`).
 * @param {Function} [loadDictionary] - Loads one locale dictionary.
 * @returns {Promise<Function>} A synchronous `dictRequire` for twake-i18n.
 */
export async function loadLocales(locale, loadDictionary = importLocale) {
  const [dictRequire] = await Promise.all([
    loadDriveLocales(locale, loadDictionary),
    // The dictionaries of the libraries and the locale of the dates, which
    // share the chunk of this locale
    loadRegisteredLocales(locale)
  ])
  return dictRequire
}

async function loadDriveLocales(locale, loadDictionary) {
  loadedLocale = locale
  // A failed fallback chunk renders translation keys rather than a blank page
  const fallbackDictionaryPromise = loadDictionary(FALLBACK_LOCALE).catch(
    () => ({})
  )
  if (locale === FALLBACK_LOCALE) {
    const fallbackDictionary = await fallbackDictionaryPromise
    loadedDictRequire = () => fallbackDictionary
    return loadedDictRequire
  }

  const [fallbackDictionary, currentDictionary] = await Promise.all([
    fallbackDictionaryPromise,
    loadDictionary(locale).catch(() => null)
  ])

  loadedDictRequire = requestedLocale =>
    requestedLocale === locale
      ? (currentDictionary ?? fallbackDictionary)
      : fallbackDictionary
  return loadedDictRequire
}

export const getDriveI18n = () => {
  const polyglot = makePolyglot(loadedLocale, loadedDictRequire)
  return {
    t: polyglot.t.bind(polyglot),
    f: initFormat(loadedLocale),
    lang: loadedLocale
  }
}
