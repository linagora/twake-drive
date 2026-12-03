import { makePolyglot } from './i18nOverrides'

const dictionaries = {
  en: { Nav: { item_shared_drives: 'Team drives', item_drive: 'Files' } },
  fr: { Nav: { item_shared_drives: "Drives d'équipe", item_drive: 'Fichiers' } }
}
const dictRequire = lang => dictionaries[lang]

describe('makePolyglot', () => {
  afterEach(() => {
    delete window.I18N_OVERRIDES
  })

  it('shows the texts of the product without overrides', () => {
    const polyglot = makePolyglot('fr', dictRequire)

    expect(polyglot.t('Nav.item_shared_drives')).toBe("Drives d'équipe")
  })

  it('shows the wording of the deployment for the language', () => {
    window.I18N_OVERRIDES = {
      en: { 'Nav.item_shared_drives': 'Unit drives' },
      fr: { 'Nav.item_shared_drives': "Drives d'unité" }
    }

    const polyglot = makePolyglot('fr', dictRequire)

    expect(polyglot.t('Nav.item_shared_drives')).toBe("Drives d'unité")
    expect(polyglot.t('Nav.item_drive')).toBe('Fichiers')
  })

  it('keeps the texts of a language without overrides', () => {
    window.I18N_OVERRIDES = { en: { 'Nav.item_shared_drives': 'Unit drives' } }

    const polyglot = makePolyglot('fr', dictRequire)

    expect(polyglot.t('Nav.item_shared_drives')).toBe("Drives d'équipe")
  })
})
