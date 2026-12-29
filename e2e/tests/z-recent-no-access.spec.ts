import { copyFile } from "fs/promises";
import path from "path";

import { USERS } from "../helpers/config";
import { test, expect, stamp, safeUnlink } from "../helpers/fixtures";
import { DEFAULT_FLAGS, setFlags } from "../helpers/flags";
import {
  createAndShareFolderWithBob,
  openSharedDrive,
  waitForSharingRow,
} from "../helpers/sharing";
import { RecentNoAccessPage } from "../pages/RecentNoAccessPage";
import { SidebarPage } from "../pages/SidebarPage";

const FIXTURE_DIR = path.resolve(__dirname, "..", "fixtures");
const SAMPLE = path.join(FIXTURE_DIR, "sample.txt");

const DRIVE_NAME = `Recent Revoked ${stamp()}`;
const BOB_FILE_NAME = `recent-revoked-${stamp()}.txt`;

test.describe.serial("Recents after Bob loses access to a shared drive", () => {
  test.beforeAll(() => {
    setFlags(USERS.bob.instance, {
      ...DEFAULT_FLAGS,
      "drive.recents.enabled": true,
    });
  });

  test.afterAll(() => {
    setFlags(USERS.bob.instance, DEFAULT_FLAGS);
  });

  test("Alice shares a drive with Bob as Editor", async ({
    alicePage,
    aliceDrive,
  }) => {
    await createAndShareFolderWithBob(alicePage, aliceDrive, DRIVE_NAME, {
      role: "Editor",
    });
  });

  test("Bob uploads a file into the drive, so it lands in his Recents", async ({
    bobPage,
    bobDrive,
  }) => {
    const filePath = path.join(FIXTURE_DIR, BOB_FILE_NAME);
    await copyFile(SAMPLE, filePath);
    try {
      await openSharedDrive(bobPage, USERS.bob, bobDrive, DRIVE_NAME);
      await bobDrive.uploadFiles(filePath);
      await bobDrive.row(BOB_FILE_NAME).waitVisible();
    } finally {
      await safeUnlink(filePath);
    }
  });

  test("Alice removes Bob and the drive drops out of his Sharings", async ({
    alicePage,
    aliceDrive,
    bobPage,
    bobDrive,
  }) => {
    await waitForSharingRow(
      alicePage,
      USERS.alice,
      aliceDrive,
      DRIVE_NAME,
      "by-me",
    );
    const modal = await aliceDrive.row(DRIVE_NAME).share();
    await modal.removeMember("bob");
    await modal.close();

    await expect(async () => {
      await bobPage.goto(`${USERS.bob.appUrl}/#/sharings`);
      await bobDrive.row(DRIVE_NAME).waitHidden({ timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
  });

  test("Bob opens the file from Recents and sees the no-access page", async ({
    bobPage,
    bobDrive,
  }) => {
    const sidebar = new SidebarPage(bobPage);
    await sidebar.goToRecent();
    await bobDrive.row(BOB_FILE_NAME).open();

    await new RecentNoAccessPage(bobPage).expectShown();
  });
});
