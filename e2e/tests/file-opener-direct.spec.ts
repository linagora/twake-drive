import { USERS } from '../helpers/config'
import { test, stamp } from '../helpers/fixtures'
import { createFile } from '../helpers/stack'
import { FileOpenPage } from '../pages/FileOpenPage'

test('A direct file address opens that file in the viewer', async ({
  alicePage
}) => {
  const name = `direct-open-${stamp()}.txt`
  const fileId = await createFile({
    instance: USERS.alice.instance,
    name,
    content: 'direct open content'
  })
  await createFile({
    instance: USERS.alice.instance,
    name: `direct-other-${stamp()}.txt`,
    content: 'another file'
  })

  const opener = new FileOpenPage(alicePage)
  await opener.openDirect(fileId)

  await opener.expectShown(name, 'direct open content')
})
