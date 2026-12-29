import { USERS } from '../helpers/config'
import { stamp, test } from '../helpers/fixtures'
import { DEFAULT_FLAGS, setFlags } from '../helpers/flags'
import { createFile, createFolder } from '../helpers/stack'
import { AiSummaryPage } from '../pages/AiSummaryPage'

const ALICE = USERS.alice
const DOCUMENT_TEXT = 'Quarterly plan for the drive.'
const SIMULATED_SUMMARY = 'Simulated summary: the plan sets three goals.'

test.describe('Summary by AI', () => {
  test.beforeAll(() => {
    setFlags(ALICE.instance, {
      ...DEFAULT_FLAGS,
      'ai.available': true,
      'cozy.assistant.enabled': true,
      'drive.summary': { types: ['text/plain'] }
    })
  })
  // The stack merges flags: DEFAULT_FLAGS alone turns these back off
  test.afterAll(() => {
    setFlags(ALICE.instance, DEFAULT_FLAGS)
  })

  test('shows the simulated answer in the viewer panel', async ({
    alicePage,
    aliceDrive
  }) => {
    const folderId = await createFolder({
      instance: ALICE.instance,
      name: `AI summary ${stamp()}`
    })
    const name = `summary-${stamp()}.txt`
    await createFile({
      instance: ALICE.instance,
      name,
      content: DOCUMENT_TEXT,
      parentId: folderId
    })
    const summary = new AiSummaryPage(alicePage)
    await summary.stubAssistant({
      documentText: DOCUMENT_TEXT,
      summary: SIMULATED_SUMMARY
    })

    await alicePage.goto(`${ALICE.appUrl}/#/folder/${folderId}`)
    await summary.summariseFromMenu(aliceDrive.row(name))

    await summary.expectSummary(SIMULATED_SUMMARY)
  })
})
