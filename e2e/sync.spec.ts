import { expect, test } from "@playwright/test";

import { BOOK_TITLE, importBook } from "./import-book";

/**
 * Sync through the Settings UI against the real handlers, which the dev server
 * runs over an in-process database (backend/dev/vite-dev-api.ts).
 *
 * Every test on the server shares that database, and only its first user can
 * set up without an invite. So this runs in one project, and never retries: a
 * second attempt would be asked for an invite and hide the first failure.
 */
test.describe.configure({ retries: 0 });

test("sets up sync, expires, and recovers the library", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "needs the first setup");
  test.setTimeout(90_000);

  await importBook(page);
  await page.goto("/settings");

  // Set up. The first request also starts the database.
  await page.getByRole("button", { name: "Set up sync" }).click();
  const keyDialog = page.getByRole("alertdialog", {
    name: "Save your encryption key",
  });
  await expect(keyDialog).toBeVisible({ timeout: 30_000 });
  await expect(keyDialog.locator("code")).toHaveText(
    /^([A-Z2-7]{4}-){13}[A-Z2-7]{4}$/,
  );

  // Saving the key starts the first sync.
  await expect(page.getByText("Not synced yet")).toBeVisible();
  await keyDialog.getByRole("button", { name: "I've saved it" }).click();
  await expect(
    page.getByText(/^Last synced at .* across 1 device$/),
  ).toBeVisible({ timeout: 20_000 });

  // Expiry goes by the server's clock, so the device's row is aged there.
  const deviceId = await page.evaluate(() =>
    localStorage.getItem("librune-sync-device-id"),
  );
  const aged = await page.request.post(`/dev-expire/${deviceId}`);
  expect(aged.status()).toBe(204);
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText("Sync has stopped")).toBeVisible();

  // With the library emptied, the book can only come back from the synced copy.
  await page.getByRole("button", { name: "Delete all" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Library cleared")).toBeVisible();

  await page.getByRole("button", { name: "Resync" }).click();
  await expect(page.getByRole("button", { name: "Sync now" })).toBeEnabled({
    timeout: 20_000,
  });
  await page.goto("/library");
  await expect(page.getByRole("link", { name: BOOK_TITLE })).toBeVisible({
    timeout: 20_000,
  });
});
