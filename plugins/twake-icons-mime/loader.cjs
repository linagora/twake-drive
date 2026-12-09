// @linagora/twake-icons inlines a copy of mime 4 (its database and its
// class), built when the module loads, so the minifier keeps it: ~90 kB
// in every page, next to the mime package Drive already bundles. Replace
// the copy with an import of that package, the same object
// (new Mime(standard, other)._freeze()). If the markers move, fail the
// build rather than keep the copy unnoticed.
const START = '// ../../node_modules/mime/dist/types/other.js'
const END =
  'var src_default = new Mime_default(standard_default, other_default)._freeze();'

module.exports = function twakeIconsMimeLoader(source) {
  const start = source.indexOf(START)
  const end = source.indexOf(END)
  if (start < 0 || end < start) {
    throw new Error(
      'plugins/twake-icons-mime: the inlined mime of @linagora/twake-icons moved, update the loader'
    )
  }
  return `${source.slice(0, start)}import src_default from "mime";${source.slice(end + END.length)}`
}
