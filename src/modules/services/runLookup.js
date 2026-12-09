import { lookupReferencedFiles } from '@/modules/services/lookupReferences'

/**
 * Answers a LOOKUP intent with the files referenced by what the caller sent,
 * or with the error. Nothing is sent once `signal` aborts.
 */
export const runLookup = async (client, service, signal) => {
  try {
    // Let an abort (React's effect cleanup of a discarded mount) come before any I/O.
    await Promise.resolve()
    if (signal.aborted) return
    const result = await lookupReferencedFiles(client, service.getData())
    if (!signal.aborted) service.terminate(result)
  } catch (error) {
    // A new error: the one of a request may hold its `Response`, which
    // postMessage cannot clone
    if (!signal.aborted)
      service.throw(new Error(error?.message || String(error)))
  }
}
