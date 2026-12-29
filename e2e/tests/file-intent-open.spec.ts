import { USERS } from "../helpers/config";
import { test, stamp } from "../helpers/fixtures";
import { createFile } from "../helpers/stack";
import { IntentCallerPage } from "../pages/IntentCallerPage";

test("An OPEN intent from a caller page shows that file in its frame", async ({
  alicePage,
}) => {
  const name = `intent-open-${stamp()}.txt`;
  const other = `intent-open-other-${stamp()}.txt`;
  const fileId = await createFile({
    instance: USERS.alice.instance,
    name,
    content: "opened by intent",
  });
  await createFile({
    instance: USERS.alice.instance,
    name: other,
    content: "not this one",
  });

  const caller = new IntentCallerPage(alicePage);
  await caller.open();
  await caller.openFile(fileId);

  await caller.expectFrameShows(name, other);
});
