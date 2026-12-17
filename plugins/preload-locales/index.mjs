// src/locales/index.js loads the current locale and the English fallback as
// async chunks once the main bundle runs, a round trip before the first
// render. cozy-stack renders index.html as a Go template, so preload English
// and, through `{{if eq .Locale}}`, the instance locale while the main bundle
// downloads. On the public page, anonymous visitors use their browser locale,
// so for them the instance locale preload can be unused.
// cozy-flagship-app serves index.html itself and only substitutes `{{.Key}}`:
// the condition stays inside the rel attribute so that, left unrendered, it
// gives an inert link instead of visible text. Backquotes keep the attribute
// quotes balanced.
// Libraries name their dictionary chunks the same way, so Rspack merges them
// into the app's chunk group, and its vendor split can move their part into
// another chunk: preload every file of the group.
export const addLocalePreloads = (html, { namedChunkGroups, publicPath }) => {
  const preloads = []
  for (const [name, chunkGroup] of namedChunkGroups) {
    const locale = name.match(/^locale-(.+)-json$/)?.[1]
    if (!locale) continue
    const rel =
      locale === 'en'
        ? 'preload'
        : `{{if eq .Locale \`${locale}\`}}preload{{end}}`
    for (const file of chunkGroup.getFiles()) {
      if (!file.endsWith('.js')) continue
      preloads.push(
        `<link rel="${rel}" as="script" href="${publicPath}${file}" />`
      )
    }
  }
  return html.replace('</head>', `${preloads.join('\n')}\n</head>`)
}

export const preloadLocalesPlugin = {
  name: 'preload-locales',
  setup(api) {
    api.modifyHTML((html, { compilation }) =>
      addLocalePreloads(html, {
        namedChunkGroups: compilation.namedChunkGroups,
        publicPath: compilation.outputOptions.publicPath
      })
    )
  }
}
