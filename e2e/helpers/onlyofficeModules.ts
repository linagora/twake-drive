import type { BrowserContext } from '@playwright/test'

const BASE_VIEW = 'common/main/lib/component/BaseView'
const DESKTOP = 'common/main/lib/controller/Desktop'
const TOOLTIP = 'common/main/lib/mods/tooltip'
const UTILS = 'common/main/lib/util/utils'
const WINDOW = 'common/main/lib/component/Window'

// What these modules of the Document Server use without declaring it
const UNDECLARED_DEPENDENCIES: Record<string, string[]> = {
  'common/main/lib/component/ColorPaletteExt': [BASE_VIEW],
  'common/main/lib/component/ComboBoxFonts': [DESKTOP, UTILS],
  'common/main/lib/component/DimensionPicker': [UTILS],
  'common/main/lib/component/HSBColorPicker': [BASE_VIEW],
  'common/main/lib/component/MaskedField': [BASE_VIEW],
  'common/main/lib/component/TextareaField': [BASE_VIEW],
  'common/main/lib/view/ExtendedColorDialog': [WINDOW],
  'documenteditor/main/app/controller/Main': [UTILS],
  'presentationeditor/main/app/controller/Main': [UTILS],
  tip: [TOOLTIP]
}

/**
 * Has the editors of the Document Server load each module after the ones it
 * uses. Without this, a module that comes before its base throws, and the
 * editor stays on its spinner until the page is reloaded:
 * https://github.com/ONLYOFFICE/DocumentServer/issues/3822. To remove once the
 * Document Server of the suite declares these dependencies.
 */
export const orderOnlyOfficeModules = async (
  context: BrowserContext
): Promise<void> => {
  await context.addInitScript(dependencies => {
    const isEditor =
      location.hostname.startsWith('onlyoffice.') &&
      location.pathname.includes('/web-apps/')
    if (!isEditor) return
    // The page of the editor sets this global to the configuration RequireJS
    // starts with, and RequireJS then sets it to its own function
    let current: unknown
    Object.defineProperty(window, 'require', {
      configurable: true,
      get: () => current,
      set: (value: unknown) => {
        current =
          typeof value === 'object' ? { ...value, shim: dependencies } : value
      }
    })
  }, UNDECLARED_DEPENDENCIES)
}
