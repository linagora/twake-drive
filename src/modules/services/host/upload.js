import {
  isFilesUpload,
  uploadFilesToDrive
} from '@/modules/services/uploadFiles'
import {
  normalizeUrlUploadError,
  uploadFileFromUrl
} from '@/modules/services/uploadFromUrl'

/**
 * The UPLOAD intent without a screen, as the V1 `Upload` component runs it:
 * local files with their progress when the caller asks for it, or one file
 * from a URL. The signal aborts when the caller dismisses the request.
 */
export async function uploadToDrive(client, data, signal, progress) {
  const isFiles = isFilesUpload(data)
  try {
    if (isFiles) {
      const onProgress = data.progress === true ? progress : null
      return await uploadFilesToDrive(client, data, signal, onProgress)
    }
    return await uploadFileFromUrl(client, data, signal)
  } catch (error) {
    throw isFiles ? error : normalizeUrlUploadError(error)
  }
}
