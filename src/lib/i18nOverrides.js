import { applyOverrides, initTranslation } from 'twake-i18n'

/**
 * Texts of the deployment by language (`{ fr: { 'some.key': 'Text' } }`),
 * set by the `drive/i18n-overrides.js` asset of the stack context, loaded
 * deferred: read it once the page is parsed (`DOMContentLoaded`).
 *
 * @returns {Record<string, Record<string, unknown>> | null}
 */
export const getI18nOverrides = () => window.I18N_OVERRIDES ?? null

/**
 * Makes the Polyglot instance of a language, with the texts of the deployment
 * in place of the ones of the dictionaries.
 *
 * @param {string} lang - The language of the texts
 * @param {Function} dictRequire - Returns the dictionary of a language
 * @returns {object} The Polyglot instance
 */
export const makePolyglot = (lang, dictRequire) =>
  applyOverrides(initTranslation(lang, dictRequire), getI18nOverrides()?.[lang])
