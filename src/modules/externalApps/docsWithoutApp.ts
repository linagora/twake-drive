import { isDocs } from 'cozy-client/dist/models/file'
import flag from 'cozy-flags'

import { isProtectedDocsPointer } from './pointerApps'

/**
 * A Docs document that no installed app opens, as on a public page where the
 * app catalog is out of reach: with drive.docs-v2.enabled it must never fall
 * back to the docs app of the instance, nor to its own empty content.
 */
export const isDocsWithoutApp = (
  file: Parameters<typeof isDocs>[0],
  pointerURL: string | null
): boolean =>
  !pointerURL &&
  (isProtectedDocsPointer(file) ||
    (Boolean(flag('drive.docs-v2.enabled')) && isDocs(file)))
