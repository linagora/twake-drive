import get from 'lodash/get'

import {
  FileTypeAudio,
  FileTypeBin,
  FileTypeCode,
  FileTypeFiles,
  FileTypeFolder,
  FileTypeImage,
  FileTypeNote,
  FileTypePdf,
  FileTypeSheet,
  FileTypeSlide,
  FileTypeText,
  FileTypeVideo,
  FileTypeZip
} from '@linagora/twake-icons'
import flag from 'cozy-flags'

import IconDocs from '@/assets/icons/icon-docs.svg'
import IconExcalidraw from '@/assets/icons/icon-excalidraw.svg'
import IconGrist from '@/assets/icons/icon-grist.svg'
import IconTwakeDocs from '@/assets/icons/icon-twake-docs.svg'
import { getFileMimetype } from '@/lib/getFileMimetype'
import {
  GRIST_MIME,
  isPointerMimeEnabled
} from '@/modules/externalApps/pointerApps'

export const MIME_TYPE_ICONS = {
  audio: FileTypeAudio,
  bin: FileTypeBin,
  code: FileTypeCode,
  image: FileTypeImage,
  pdf: FileTypePdf,
  sheet: FileTypeSheet,
  slide: FileTypeSlide,
  text: FileTypeText,
  video: FileTypeVideo,
  zip: FileTypeZip
}

/**
 * Returns the appropriate icon for a given file based on its mime type.
 *
 * @param {boolean} isDirectory
 * @param {string} name
 * @param {string} mime
 * @returns {import('react').ComponentType<import('react').SVGAttributes<SVGSVGElement>>}
 */
const getMimeTypeIcon = (isDirectory, name, mime) => {
  if (isDirectory) {
    return FileTypeFolder
  } else if (/\.cozy-note$/.test(name)) {
    return FileTypeNote
  } else if (/\.docs-note$/.test(name)) {
    return flag('drive.docs-v2.enabled') ? IconTwakeDocs : IconDocs
  } else if (/\.grist$/.test(name) && isPointerMimeEnabled(GRIST_MIME)) {
    return IconGrist
  } else if (/\.excalidraw$/.test(name)) {
    return IconExcalidraw
  } else if (/\.(vcf|ics)$/i.test(name)) {
    // Contacts and events have a text/* mime type but are not text documents
    return FileTypeFiles
  } else {
    const type = getFileMimetype(mime, name)
    return get(MIME_TYPE_ICONS, type, FileTypeFiles)
  }
}

export default getMimeTypeIcon
