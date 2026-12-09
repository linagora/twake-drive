import { fileURLToPath } from 'node:url'

import { defineConfig, mergeRsbuildConfig } from '@rsbuild/core'
import { RsdoctorRspackPlugin } from '@rsdoctor/core'
import { getRsbuildConfig } from 'rsbuild-config-cozy-app'

import { preloadLocalesPlugin } from './plugins/preload-locales/index.mjs'

const config = getRsbuildConfig({
  title: 'Twake Drive',
  hasServices: true,
  hasPublic: true,
  hasIntents: true
})

// rsbuild-config-cozy-app declares one environment (= one rspack compilation)
// per web target, so the three targets each re-bundle React, cozy-* and the
// editors into their own static/ tree and the registry tarball pays for every
// module up to three times. We replace those three environments with a single
// `web` environment holding the three entries: one chunk graph means shared
// modules are emitted exactly once, under one static/ tree.
//
// All hashed assets stay in build/static and are served by the `/static`
// route, declared `public: true` in manifest.webapp so the public (shared
// link) pages can load them without auth. The main entry's HTML stays at the
// bundle root (build/index.html, see tools.htmlPlugin) so the `/` route serves
// it and the native app can load it directly; public/intents keep their own
// [name]/index.html.
const { main, public: publicEnv, intents, services } = config.environments

// Drive's own intents have a page each, with the code of its service only
// (manifest.webapp, `intents`): src/targets/intent-*. The page of every
// intent, /intents, stays for the others and the intents created before.
const templates = {
  main: main.html.template,
  public: publicEnv.html.template,
  intents: intents.html.template,
  'intent-open': intents.html.template,
  'intent-pick': intents.html.template,
  'intent-move': intents.html.template,
  'intent-background': './src/targets/intent-background/index.ejs'
}

// The pages of the intents are not split into chunks shared with the other
// pages: one file each (with their lazy chunks), not ~20 that an HTTP/1.1
// connection pool of 6 downloads in turns.
const INTENT_PAGES = new Set([
  'intent-open',
  'intent-pick',
  'intent-move',
  'intent-background'
])

// A few large scripts, not one: Chrome compiles scripts in parallel, a
// single one of 1.9 MB on one thread (the first request of MOVE came 55 ms
// later than with 20 scripts). Shared by the pages of the intents only, so
// that one's libraries are in the cache for the next.
const intentLibraryGroup = (name, test, priority) => ({
  name,
  test,
  priority,
  chunks: chunk => INTENT_PAGES.has(chunk.name),
  enforce: true
})
const INTENT_LIBRARY_GROUPS = {
  intentReact: intentLibraryGroup(
    'intent-lib-react',
    /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
    30
  ),
  intentCozy: intentLibraryGroup(
    'intent-lib-cozy',
    /[\\/]node_modules[\\/](?:cozy-client|cozy-stack-client|cozy-flags|cozy-realtime|cozy-interapp|cozy-minilog|@cozy[\\/]minilog|sift|qs|lodash|date-fns|mime)[\\/]/,
    20
  ),
  intentUi: intentLibraryGroup(
    'intent-lib-ui',
    /[\\/]node_modules[\\/](?:@material-ui|cozy-ui|cozy-ui-plus|@linagora[\\/]twake-icons|react-virtuoso|jss[^\\/]*|popper\.js|react-transition-group|css-vendor)[\\/]/,
    10
  )
}

config.environments = {
  web: {
    splitChunks: {
      preset: 'default',
      chunks: chunk => !INTENT_PAGES.has(chunk.name),
      cacheGroups: INTENT_LIBRARY_GROUPS
    },
    html: {
      template: ({ entryName }) => templates[entryName]
    },
    source: {
      entry: {
        main: main.source.entry.main,
        public: publicEnv.source.entry.public,
        intents: intents.source.entry.intents,
        'intent-open': './src/targets/intent-open/index.jsx',
        'intent-pick': './src/targets/intent-pick/index.jsx',
        'intent-move': './src/targets/intent-move/index.jsx',
        'intent-background': './src/targets/intent-background/index.js'
      }
    },
    output: {
      target: 'web',
      filename: {
        html: '[name]/index.html'
      },
      distPath: {
        root: 'build'
      },
      copy: [
        // manifest.webapp, README, LICENSE and public/ -> assets, as the
        // generated main environment declared them.
        ...main.output.copy,
        {
          from: 'src/assets/onlyOffice',
          to: 'onlyOffice'
        },
        {
          from: 'src/assets/favicons',
          to: 'favicons'
        },
        {
          from: 'src/assets/embed',
          to: 'embed'
        },
        // Self-host the Excalidraw fonts (the default unpkg CDN is blocked by
        // our CSP). Since 0.18 the library fetches them at runtime from
        // `${EXCALIDRAW_ASSET_PATH}fonts/...`; the asset path is set to
        // /static/ in src/modules/views/Excalidraw/setupAssetPath.js. The prod
        // and dev font sets are byte-identical, so we copy only the prod one.
        // `info.minimized` stops rspack from re-minifying the prebuilt assets.
        //
        // Xiaolai is excluded: it is Excalidraw's CJK fallback font, ~12 MB of
        // woff2 subsets (every other font set is <1 MB total), and we do not
        // ship CJK glyph rendering for drawings.
        {
          from: 'node_modules/@excalidraw/excalidraw/dist/prod/fonts',
          to: 'static/fonts',
          globOptions: { ignore: ['**/Xiaolai/**'] },
          info: { minimized: true }
        },
        // Self-host the EmbedPDF (PDF editor) runtime assets. The library
        // otherwise fetches them from jsDelivr, which our CSP blocks. Everything
        // lands under static/ (the public route) and is wired up in
        // src/modules/views/Pdf/pdfAssets.js. `info.minimized` stops rspack from
        // re-processing these prebuilt binaries.
        //
        // 1. The Pdfium wasm engine.
        {
          from: 'node_modules/@embedpdf/pdfium/dist/pdfium.wasm',
          to: 'static/pdfium.wasm',
          info: { minimized: true }
        },
        // 2. The default stamp library (manifest.json + stamps.pdf per locale).
        {
          from: 'node_modules/@embedpdf/default-stamps',
          to: 'static/embedpdf-stamps',
          globOptions: { ignore: ['**/package.json', '**/LICENSE'] },
          info: { minimized: true }
        },
        // 3. Glyph-fallback fonts. Only Latin (covers Cyrillic/Greek/Vietnamese),
        // Arabic and Hebrew are shipped; the ~140 MB CJK packages are omitted
        // (see pdfAssets.js). Fonts are fetched lazily, only when a PDF needs them.
        //
        // For Latin we ship only Regular (400) and Bold (700): the full Noto Sans
        // family is 18 files / ~5 MB gzipped, which would blow the 20 MB registry
        // budget, and fallback rendering does not need the extra weights/italics.
        // pdfAssets.js maps exactly these two files.
        {
          from: 'node_modules/@embedpdf/fonts-latin/fonts/NotoSans-Regular.ttf',
          to: 'static/embedpdf-fonts/latin/NotoSans-Regular.ttf',
          info: { minimized: true }
        },
        {
          from: 'node_modules/@embedpdf/fonts-latin/fonts/NotoSans-Bold.ttf',
          to: 'static/embedpdf-fonts/latin/NotoSans-Bold.ttf',
          info: { minimized: true }
        },
        {
          from: 'node_modules/@embedpdf/fonts-arabic/fonts',
          to: 'static/embedpdf-fonts/arabic',
          info: { minimized: true }
        },
        {
          from: 'node_modules/@embedpdf/fonts-hebrew/fonts',
          to: 'static/embedpdf-fonts/hebrew',
          info: { minimized: true }
        }
      ]
    },
    tools: {
      // One environment emits every entry's HTML as `[name]/index.html`, which
      // would put the main app at /main/index.html. The native (flagship) app
      // loads the bundle's root index.html directly, so the main entry must stay
      // at build/index.html; the other entries keep their per-name folder.
      htmlPlugin(htmlConfig, { entryName }) {
        htmlConfig.filename =
          entryName === 'main' ? 'index.html' : `${entryName}/index.html`
      },
      rspack: {
        module: {
          rules: [
            {
              // react-pdf declares no side effects, yet its index resets the
              // pdf.js worker. Run it before src/lib/pdfjsWorker.js sets ours.
              test: /react-pdf[\\/]dist[\\/]esm[\\/]index\.js$/,
              sideEffects: true
            },
            {
              // Only the locales a page loads, not the ones of every library
              // (plugins/library-locales/loader.cjs).
              test: /(?:cozy-sharing[\\/]locales|cozy-client[\\/]dist[\\/]models[\\/]document[\\/]locales)[\\/][a-z_A-Z]+\.json$/,
              resourceQuery: { not: [/real/] },
              type: 'javascript/auto',
              loader: fileURLToPath(
                new URL('./plugins/library-locales/loader.cjs', import.meta.url)
              )
            },
            {
              // twake-icons' own copy of mime: the one Drive bundles instead
              // (plugins/twake-icons-mime/loader.cjs).
              test: /@linagora[\\/]twake-icons[\\/]dist[\\/]index\.js$/,
              loader: fileURLToPath(
                new URL(
                  './plugins/twake-icons-mime/loader.cjs',
                  import.meta.url
                )
              )
            }
          ]
        },
        output: {
          // Asset modules without a dedicated rsbuild rule (e.g. the pdf.js
          // worker set up in src/lib/pdfjsWorker.js) default to `[hash][ext]`
          // at the build root, which only the private `/` route serves. Keep
          // them under static/ so the public route covers them too.
          assetModuleFilename: 'static/resource/[hash][ext][query]'
        },
        plugins: [
          {
            // @embedpdf/pdfium references its wasm with
            // `new URL('pdfium.wasm', import.meta.url)`, which rspack bundles as
            // a second ~4.6 MB (2 MB gzipped) copy under static/wasm/*.module.wasm
            // (an asyncWebAssembly asset a module rule can't override). We serve
            // the wasm ourselves (config.wasmUrl -> /static/pdfium.wasm, see
            // pdfAssets.js) and the engine never falls back to the bundled copy,
            // so it is dead weight. Drop it before emit to stay under the 20 MB
            // registry size limit.
            apply(compiler) {
              compiler.hooks.emit.tap(
                'drop-bundled-pdfium-wasm',
                compilation => {
                  for (const name of Object.keys(compilation.assets)) {
                    if (/static[\\/]wasm[\\/].*\.module\.wasm$/.test(name)) {
                      delete compilation.assets[name]
                    }
                  }
                }
              )
            }
          }
        ]
      }
    }
  },
  services
}

const mergedConfig = mergeRsbuildConfig(config, {
  plugins: [preloadLocalesPlugin],
  // Rsbuild enables dev.lazyCompilation by default, which defers compiling async
  // chunks until the browser requests them from the dev server's on-demand
  // compile endpoint. That endpoint lives on the rsbuild dev server, but the app
  // is served by cozy-stack on a different origin, so the request hits cozy-stack
  // and 404s. The EmbedPDF (Pdfium) engine the PDF editor loads as an async chunk
  // then never finishes initializing and the editor hangs. Disable it so chunks
  // compile eagerly; HMR is unaffected.
  dev: {
    lazyCompilation: false
  },
  source: {
    define: {
      // Error reporting is opt-in: a build without SENTRY_DSN initialises no
      // reporter at all, so a deployment reports to the collector it operates
      // or to none.
      'process.env.SENTRY_DSN': JSON.stringify(process.env.SENTRY_DSN ?? '')
    }
  },
  resolve: {
    alias: {
      // @linagora/twake-icons by its file, so that a request may carry a query
      // (its package exports refuse one): '@twake-icons-index?icon-index' is an
      // instance of the module of its own, see src/components/IconPicker/IconIndex.js.
      '@twake-icons-index': fileURLToPath(
        import.meta.resolve('@linagora/twake-icons')
      ),
      // cozy-viewer requires the CommonJS build of react-pdf. Both builds
      // reset the pdf.js worker on load, so keep a single one or it
      // overwrites the worker set up in src/lib/pdfjsWorker.js.
      'react-pdf$': 'react-pdf/dist/esm/index.js',
      // The legacy build polyfills Promise.withResolvers, missing before
      // Safari 17.4, in both the main thread and the worker.
      'pdfjs-dist$': 'pdfjs-dist/legacy/build/pdf.mjs'
    }
  },
  // Trying rsdoctor in CI to measure build size
  tools: {
    rspack: {
      plugins: [
        process.env.RSDOCTOR_CI &&
          new RsdoctorRspackPlugin({
            output: {
              mode: 'brief',
              options: {
                type: ['json']
              },
              reportDir: '.'
            }
          })
      ]
    }
  }
})

export default defineConfig(mergedConfig)
