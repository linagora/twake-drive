import { DOCTYPE_FILES } from '@/lib/doctypes'

/**
 * The handlers of the intents host, one per intent Drive declares in its
 * manifest except OPEN, which has no handler in V1 either: the host
 * answers it with "method not found".
 *
 * Each handler loads its code on first use. LOOKUP and UPLOAD have no
 * screen; PICK and MOVE mount a fresh view per request.
 */
export function makeIntentHostHandlers({ client, container, lang }) {
  const showView = async request => {
    const { showIntentView } = await import(
      /* webpackChunkName: "intents-host-view" */ './IntentHostView'
    )
    return showIntentView({ client, container, lang, request })
  }

  return [
    {
      action: 'LOOKUP',
      type: DOCTYPE_FILES,
      handle: async ({ data }) => {
        const { lookupReferencedFiles } =
          await import('@/modules/services/lookupReferences')
        return lookupReferencedFiles(client, data)
      }
    },
    {
      action: 'UPLOAD',
      type: DOCTYPE_FILES,
      handle: async ({ data, signal, progress }) => {
        const { uploadToDrive } = await import('./upload')
        return uploadToDrive(client, data, signal, progress)
      }
    },
    { action: 'PICK', type: DOCTYPE_FILES, handle: showView },
    { action: 'MOVE', type: DOCTYPE_FILES, handle: showView }
  ]
}
