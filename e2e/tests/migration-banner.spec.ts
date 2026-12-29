import { USERS } from '../helpers/config'
import { test, stamp } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import {
  createMigration,
  destroyMigration,
  updateMigration,
  type MigrationDoc
} from '../helpers/nextcloudMigrations'
import { createFolder } from '../helpers/stack'
import { MigrationBannerPage } from '../pages/MigrationBannerPage'

const ALICE = USERS.alice

test.describe('Nextcloud migration banner', () => {
  test.beforeAll(() => {
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'settings.migration.enabled': true
    })
  })
  // The stack merges flags: DEFAULT_FLAGS alone turns this one off again
  test.afterAll(() => {
    setFlags(ALICE.instance, DEFAULT_FLAGS)
  })

  test('shows the running percent, then the end alert without a reload', async ({
    alicePage
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `Migration banner ${stamp()}`
    })
    let migration: MigrationDoc = await createMigration(ALICE.instance, {
      status: 'running',
      progress: {
        files_imported: 10,
        files_total: 100,
        bytes_imported: 1_000_000,
        bytes_total: 5_000_000
      }
    })
    try {
      await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
      const banner = new MigrationBannerPage(alicePage)
      // 1 MB of 5 MB imported
      await banner.expectPercent(20)
      await banner.expectImporting(100)

      migration = await updateMigration(ALICE.instance, {
        ...migration,
        status: 'completed'
      })
      await banner.expectCompletedAlert()
      await banner.expectGone()
    } finally {
      await destroyMigration(ALICE.instance, migration)
    }
  })
})
