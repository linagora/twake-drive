// The dictionaries of cozy-sharing and cozy-client, which require all their
// locales synchronously: plugins/library-locales/loader.cjs gives them these
// objects instead, which loadLibraryDictionaries fills with the locales
// loaded only. Each import shares the chunk of Drive's own locale.
const dictionaries = {}

export const libraryDictionary = (library, locale) =>
  (dictionaries[`${library}/${locale}`] ??= {})

/* eslint-disable import/no-unresolved */
const IMPORTS = {
  de: () => [
    import(
      /* webpackChunkName: "locale-de-json" */ 'cozy-sharing/locales/de.json?real'
    ),
    import(
      /* webpackChunkName: "locale-de-json" */ 'cozy-client/dist/models/document/locales/de.json?real'
    )
  ],
  en: () => [
    import(
      /* webpackChunkName: "locale-en-json" */ 'cozy-sharing/locales/en.json?real'
    ),
    import(
      /* webpackChunkName: "locale-en-json" */ 'cozy-client/dist/models/document/locales/en.json?real'
    )
  ],
  es: () => [
    import(
      /* webpackChunkName: "locale-es-json" */ 'cozy-sharing/locales/es.json?real'
    ),
    import(
      /* webpackChunkName: "locale-es-json" */ 'cozy-client/dist/models/document/locales/es.json?real'
    )
  ],
  fr: () => [
    import(
      /* webpackChunkName: "locale-fr-json" */ 'cozy-sharing/locales/fr.json?real'
    ),
    import(
      /* webpackChunkName: "locale-fr-json" */ 'cozy-client/dist/models/document/locales/fr.json?real'
    )
  ],
  it: () => [
    import(
      /* webpackChunkName: "locale-it-json" */ 'cozy-sharing/locales/it.json?real'
    ),
    import(
      /* webpackChunkName: "locale-it-json" */ 'cozy-client/dist/models/document/locales/it.json?real'
    )
  ],
  ru: () => [
    import(
      /* webpackChunkName: "locale-ru-json" */ 'cozy-sharing/locales/ru.json?real'
    ),
    import(
      /* webpackChunkName: "locale-ru-json" */ 'cozy-client/dist/models/document/locales/ru.json?real'
    )
  ],
  vi: () => [
    import(
      /* webpackChunkName: "locale-vi-json" */ 'cozy-sharing/locales/vi.json?real'
    ),
    import(
      /* webpackChunkName: "locale-vi-json" */ 'cozy-client/dist/models/document/locales/vi.json?real'
    )
  ]
}
/* eslint-enable import/no-unresolved */

const LIBRARIES = ['cozy-sharing', 'cozy-client']

/**
 * Fills the dictionaries of the libraries for these locales.
 *
 * @param {string[]} locales - The locales to load (e.g. `['fr', 'en']`).
 */
export async function loadLibraryDictionaries(locales) {
  await Promise.all(
    locales
      .filter(locale => IMPORTS[locale])
      .map(async locale => {
        const modules = await Promise.all(
          IMPORTS[locale]().map(promise => promise.catch(() => ({})))
        )
        modules.forEach((module, index) =>
          Object.assign(
            libraryDictionary(LIBRARIES[index], locale),
            module.default ?? module
          )
        )
      })
  )
}
