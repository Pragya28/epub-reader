import { expect, test } from "@playwright/test";

import { importBook } from "./import-book";

// The text moves a little when the book font replaces the fallback, after the
// position was restored. This allows for that and no more.
const TOLERANCE_PX = 150;

function savedChapter(): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("librune-db");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const all = open.result
        .transaction("books")
        .objectStore("books")
        .getAll();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => {
        open.result.close();
        resolve(all.result[0]?.progress?.chapterIndex);
      };
    };
  });
}

// Needs a real browser: a column width that changes when the font arrives (one
// set in `ch`) stops the browser from holding the scroll position, and the
// book reopens hundreds of pixels away.
test("a reopened book is where it was left", async ({ page }) => {
  // Mostly waiting; close to the default 30s on a fast machine.
  test.setTimeout(90_000);
  await importBook(page, "valid-book-2.epub", "Moby Dick; Or, The Whale");
  await page.waitForTimeout(1000);
  for (let i = 0; i < 3; i++) {
    // Not click(): the footer hides itself after a jump.
    await page
      .getByRole("button", { name: "Next chapter" })
      .dispatchEvent("click");
    await page.waitForTimeout(700);
  }
  await page.evaluate(() =>
    document.querySelector("iframe")!.contentWindow!.scrollBy(0, 900),
  );
  // The save follows a while after the last scroll.
  await expect
    .poll(() => page.evaluate(savedChapter), { timeout: 20_000 })
    .toBe(3);
  // The first paragraph on screen, which is what a saved position records.
  const left = await page.evaluate(
    () =>
      [
        ...document
          .querySelector("iframe")!
          .contentDocument!.querySelectorAll("p"),
      ].find((p) => p.getBoundingClientRect().bottom > 1)?.innerText,
  );
  expect(left).toBeTruthy();

  await page.reload();
  await expect(page.locator("iframe")).toBeVisible({ timeout: 20_000 });
  // Long enough for the fonts and nearby chapters to settle.
  await page.waitForTimeout(3000);
  const top = await page.evaluate((text) => {
    const book = document.querySelector("iframe")!.contentDocument!;
    return [...book.querySelectorAll("p")]
      .find((p) => p.innerText === text)
      ?.getBoundingClientRect().top;
  }, left);
  expect(Math.abs(top ?? Infinity)).toBeLessThan(TOLERANCE_PX);
});
