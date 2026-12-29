import { USERS } from '../helpers/config'
import { expect, test, stamp } from '../helpers/fixtures'
import { referenceFile } from '../helpers/references'
import { createFile } from '../helpers/stack'
import { IntentCallerPage } from '../pages/IntentCallerPage'

test('A LOOKUP intent returns only the file asked for by its reference', async ({
  alicePage
}) => {
  const wantedRef = {
    type: 'io.cozy.mails.attachments' as const,
    id: `lookup-account-${stamp()}:mail-${stamp()}:blob-${stamp()}`
  }
  const otherRef = {
    type: 'io.cozy.mails.attachments' as const,
    id: `lookup-account-${stamp()}:mail-${stamp()}:blob-${stamp()}`
  }
  const wanted = await createFile({
    instance: USERS.alice.instance,
    name: `lookup-wanted-${stamp()}.txt`,
    content: 'wanted'
  })
  const other = await createFile({
    instance: USERS.alice.instance,
    name: `lookup-other-${stamp()}.txt`,
    content: 'other'
  })
  await referenceFile(USERS.alice.instance, wanted, [wantedRef])
  await referenceFile(USERS.alice.instance, other, [otherRef])

  const caller = new IntentCallerPage(alicePage)
  await caller.open()
  const result = await caller.lookup([wantedRef])

  expect(result).toEqual({ files: { [wantedRef.id]: { fileId: wanted } } })
  expect(Object.values(result.files)).not.toContainEqual({ fileId: other })
})
