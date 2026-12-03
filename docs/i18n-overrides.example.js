// Texts of this deployment, in place of the ones of Twake Drive.
// Add it to the context of the instances with cozy-stack assets add, under
// the name /drive/i18n-overrides.js (see the README). Without it, the
// product texts show.
//
// Per language code (en, fr, de, ...): the dotted path of a text in
// src/locales/<lang>.json, and the text to show instead. A text keeps the
// %{placeholders} of the one it replaces. A key the product does not have
// changes nothing.
// Here, team drives are named after units.
var I18N_OVERRIDES = {
  fr: {
    'Nav.item_shared_drives': "Drives d'unité",
    'toolbar.sharings_tab_drives': "Drives d'unité"
  },
  en: {
    'Nav.item_shared_drives': 'Unit drives',
    'toolbar.sharings_tab_drives': 'Unit drives'
  }
}
