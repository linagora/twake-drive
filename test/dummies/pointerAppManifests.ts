// Pointer declarations from twake-docs e721ac6ec662dd9d6ef5238c10b4755f8ea51534
// and twake-grist e2066f89324d7439edece31b29836667db6e317a, manifest/manifest.webapp.
export const docsng = {
  name: 'Docs',
  slug: 'docsng',
  client_url_flag: 'docsng.embedded-app-url',
  pointers: [
    {
      mime: 'application/vnd.twake.docs',
      open: '/docs/{externalId}/',
      create: '/docs/new/?instance={instance}&dir_id={dirId}'
    }
  ]
}

export const gristng = {
  name: 'Grist',
  slug: 'gristng',
  client_url_flag: 'gristng.embedded-app-url',
  pointers: [
    {
      mime: 'application/vnd.twake.grist',
      open: '/doc/{externalId}',
      create: '/twake-ui/new?instance={instance}&dir_id={dirId}'
    }
  ]
}
