import { USERS } from "../helpers/config";
import { expect, test, stamp } from "../helpers/fixtures";
import { createFile } from "../helpers/stack";
import { IntentCallerPage } from "../pages/IntentCallerPage";

test("A LOOKUP intent returns only the file asked for by its reference", async ({
  alicePage,
}) => {
  const wanted = await createFile({
    instance: USERS.alice.instance,
    name: `lookup-wanted-${stamp()}.txt`,
    content: "wanted",
  });
  const unwanted = await createFile({
    instance: USERS.alice.instance,
    name: `lookup-unwanted-${stamp()}.txt`,
    content: "unwanted",
  });

  const caller = new IntentCallerPage(alicePage);
  await caller.open();
  const result = await caller.lookup([{ type: "io.cozy.files", id: wanted }]);

  expect(result).toEqual({ files: { [wanted]: { fileId: wanted } } });
  expect(Object.keys(result.files)).not.toContain(unwanted);
});
