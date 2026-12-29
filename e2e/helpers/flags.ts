import { stackExec } from './config'

/** A flag value: a switch, a number, a string or an object such as
 * drive.summary, which lists the mime types the summary accepts. */
export type FlagValue = boolean | string | number | Record<string, unknown>

/** Flags applied to every instance at provisioning time (global-setup).
 * Setting flags merges them into those of the instance, so a flag a spec turns
 * on is listed here as false: spreading this map then turns it off again, also
 * on a runtime kept with E2E_PERSIST. */
export const DEFAULT_FLAGS: Record<string, FlagValue> = {
  'cozy.hide-sharing-cozy-to-cozy': true,
  'drive.shared-drive.enabled': true,
  'drive.federated-shared-folder.enabled': true,
  'drive.federated-shared-modal.enabled': true,
  'drive.file-picker-demo.enabled': true,
  'drive.move-intent-demo.enabled': true,
  'cozy.search.enabled': true,
  'dataproxy.force-trusted-device.enabled': true,
  'drive.move-to-picker.enabled': true,
  'drive.default-updated-at-sort.enabled': true,
  'drive.office.enabled': true,
  'drive.office.write': true,
  'cozy.assistant.enabled': false,
  'drive.new-file-viewer-ui.enabled': false,
  'drive.onlyoffice.pdf-editing.enabled': false,
  'drive.onlyoffice.pdf-open-directly.enabled': false,
  'drive.public_link_events.enabled': false,
  'drive.recents.enabled': false,
  'settings.migration.enabled': false,
  'ai.available': false,
  'drive.sign.enabled': false,
  'drive.verify.enabled': false,
  'drive.summary': false
}

export function setFlags(
  instance: string,
  flags: Record<string, FlagValue>
): void {
  stackExec('features', 'flags', '--domain', instance, JSON.stringify(flags))
}
