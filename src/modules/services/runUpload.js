import {
  isFilesUpload,
  uploadFilesToDrive
} from '@/modules/services/uploadFiles'
import {
  normalizeUrlUploadError,
  uploadFileFromUrl
} from '@/modules/services/uploadFromUrl'

/**
 * Uploads what the caller of an UPLOAD intent sent, then ends the intent with
 * the document, or with the error. Nothing is sent once `signal` aborts.
 */
export const runUpload = async (client, service, signal) => {
  const data = service.getData()
  const isFiles = isFilesUpload(data)
  let hasTerminated = false
  try {
    // Let an abort (React's effect cleanup of a discarded mount) come before any I/O.
    await Promise.resolve()
    if (signal.aborted) return
    const onProgress =
      data.progress === true ? progress => service.sendResult(progress) : null
    const document = isFiles
      ? await uploadFilesToDrive(client, data, signal, onProgress)
      : await uploadFileFromUrl(client, data, signal)
    if (!signal.aborted) {
      hasTerminated = true
      service.terminate(document)
    }
  } catch (error) {
    if (signal.aborted || hasTerminated) return
    service.throw(isFiles ? error : normalizeUrlUploadError(error))
  }
}
