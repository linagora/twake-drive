import { createFile } from "../helpers/stack";
import { USERS } from "../helpers/config";
import { test, stamp } from "../helpers/fixtures";
import { FileOpenPage } from "../pages/FileOpenPage";

test("A direct file address opens that file in the viewer", async ({
  alicePage,
}) => {
  const name = `direct-open-${stamp()}.txt`;
  const other = `direct-other-${stamp()}.txt`;
  const fileId = await createFile({
    instance: USERS.alice.instance,
    name,
    content: "direct open",
  });
  await createFile({
    instance: USERS.alice.instance,
    name: other,
    content: "not this one",
  });

  const opener = new FileOpenPage(alicePage);
  await opener.openDirect(fileId);

  await opener.expectShown(name, other);
});
