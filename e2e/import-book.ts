import { expect, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(__dirname, "../src/tests/fixtures");
const MIN_TARGET_PX = 24;

export const BOOK_TITLE = "The Nature of a Crime";

/** Imports a fixture book from the library, which ends in the reader. */
export async function importBook(
  page: Page,
  file = "valid-book.epub",
  title = BOOK_TITLE,
) {
  await page.goto("/library");
  const fab = page.getByRole("button", { name: "Add to library" });
  await fab.click();

  // The FAB arc animates each action in from scale(0.4) (arc-fab-group.tsx),
  // so the import button only reaches full size once that transition settles.
  const importButton = page.getByRole("button", { name: "Import Book" });
  await expect(importButton).toBeVisible();
  await expect
    .poll(async () => (await importButton.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(MIN_TARGET_PX);

  const [fileChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    importButton.click(),
  ]);
  await fileChooser.setFiles(path.join(FIXTURES, file));

  // Import success navigates straight into the reader. A large book takes a
  // while when it is the first thing a cold dev server is asked for.
  await expect(page.getByRole("heading", { name: title })).toBeVisible({
    timeout: 45_000,
  });
}
