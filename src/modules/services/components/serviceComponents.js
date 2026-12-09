import LazyEmbeder from './LazyEmbeder'

// The component of each service, in a chunk of its own: an intent loads the
// code of its action only (the file picker does not evaluate the uploader, the
// mover or the lookup, nor the libraries only they use). IntentHandler starts
// the load as soon as the intent is known, before the handshake with the host
// app, so that the download overlaps it instead of following it.
const LOADERS = {
  PICK: () => import(/* webpackChunkName: "intent-pick" */ './Picker'),
  MOVE: () =>
    import(/* webpackChunkName: "intent-move" */ './MoveIntent').then(
      module => ({ default: module.MoveIntent })
    ),
  UPLOAD: () =>
    import(/* webpackChunkName: "intent-upload" */ './Upload').then(module => ({
      default: module.Upload
    })),
  LOOKUP: () => import(/* webpackChunkName: "intent-lookup" */ './Lookup'),
  // the viewer is loaded by LazyEmbeder itself
  OPEN: () => Promise.resolve({ default: LazyEmbeder })
}

/** The component of the intent's service (null: no service of io.cozy.files for this action). */
export const loadServiceComponent = async intent => {
  if (intent?.attributes?.type !== 'io.cozy.files') return null
  const load = LOADERS[intent.attributes.action]
  return load ? (await load()).default : null
}
