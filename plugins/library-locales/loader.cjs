// cozy-sharing and cozy-client require the dictionaries of all their locales
// synchronously: ~200 kB of JSON in every page for one language used. This
// loader turns each of those files into the dictionary of src/locales/
// libraryDictionaries.js, empty until loadLocales fills it with the real
// file (imported with `?real`, which this rule skips) of the locales it loads.
const path = require('path')

module.exports = function libraryLocaleLoader() {
  const locale = path.basename(this.resourcePath, '.json')
  const library = this.resourcePath.includes(
    `${path.sep}cozy-sharing${path.sep}`
  )
    ? 'cozy-sharing'
    : 'cozy-client'
  return `module.exports = require('@/locales/libraryDictionaries').libraryDictionary(${JSON.stringify(library)}, ${JSON.stringify(locale)})`
}
