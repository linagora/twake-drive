import { IOCozyFile, NextcloudFile } from 'cozy-client/types/types'

// A Nextcloud file has no parent id and belongs to no shared drive. Saying so
// lets code read `dir_id` and `driveId` on a `File` without narrowing first.
export type File =
  IOCozyFile | (NextcloudFile & { dir_id?: undefined; driveId?: undefined })

export interface FolderPickerEntry {
  _id?: string
  _type: string
  type: string
  name: string
  mime?: string
  dir_id?: string
  class?: string
  path?: string
  driveId?: string
}
