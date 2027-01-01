import { stackExec } from './config'
import { makeCozyClient } from './stack'

export const MIGRATIONS_DOCTYPE = 'io.cozy.nextcloud.migrations'

export interface MigrationDoc {
  _id: string
  _rev: string
  status: 'running' | 'completed'
  progress: {
    files_imported: number
    files_total: number
    bytes_imported: number
    bytes_total: number
  }
}

type MigrationInput = Omit<MigrationDoc, '_id' | '_rev'>

// Drive's own app token only reads this doctype, so the documents are written
// with a token of the stack CLI, as a migration on the stack would write them
const writeClient = (instance: string) =>
  makeCozyClient(
    instance,
    stackExec('instances', 'token-cli', instance, MIGRATIONS_DOCTYPE)
  )

export async function createMigration(
  instance: string,
  doc: MigrationInput
): Promise<MigrationDoc> {
  const { data } = await writeClient(instance).save({
    _type: MIGRATIONS_DOCTYPE,
    ...doc
  })
  return data as MigrationDoc
}

export async function updateMigration(
  instance: string,
  doc: MigrationDoc
): Promise<MigrationDoc> {
  const { data } = await writeClient(instance).save({
    ...doc,
    _type: MIGRATIONS_DOCTYPE
  })
  return data as MigrationDoc
}

export async function destroyMigration(
  instance: string,
  doc: MigrationDoc
): Promise<void> {
  await writeClient(instance).destroy({ ...doc, _type: MIGRATIONS_DOCTYPE })
}
