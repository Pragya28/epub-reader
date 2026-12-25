import { expect, test, type Page } from "@playwright/test";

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

// The first paragraph on screen, which is what a saved position records.
function paragraphAtTop(page: Page): Promise<string | undefined> {
  return page.evaluate(() => {
    const book = document.querySelector("iframe")!.contentDocument!;
    return [...book.querySelectorAll("p")].find(
      (p) => p.getBoundingClientRect().bottom > 1,
    )?.innerText;
  });
}

/** Opens a book partway into its fourth chapter. */
async function readIntoBook(page: Page): Promise<string> {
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
  await page.waitForTimeout(500);
  const text = await paragraphAtTop(page);
  expect(text).toBeTruthy();
  return text!;
}

// These need a real browser, since jsdom has no layout or scrolling.

// A column width that changes when the font arrives (one set in `ch`) stops
// the browser from holding the scroll position, and the book reopens hundreds
// of pixels away.
test("a reopened book is where it was left", async ({ page }) => {
  // Mostly waiting; close to the default 30s on a fast machine.
  test.setTimeout(90_000);
  const left = await readIntoBook(page);
  // The save follows a while after the last scroll.
  await expect
    .poll(() => page.evaluate(savedChapter), { timeout: 20_000 })
    .toBe(3);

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

test("changing a reading setting keeps the place", async ({ page }) => {
  test.setTimeout(90_000);
  const reading = await readIntoBook(page);
  await page
    .getByRole("button", { name: "Reading preferences" })
    .dispatchEvent("click");

  for (const change of [
    "Increase font size",
    "Increase line height",
    "Increase margins",
    "Increase paragraph spacing",
    "Decrease font size",
  ]) {
    const button = page.getByRole("button", { name: change });
    await button.click();
    await button.click();
    await page.waitForTimeout(400);
    expect.soft(await paragraphAtTop(page), change).toBe(reading);
  }

  await page.getByRole("radio", { name: "Atkinson Hyperlegible" }).click();
  // Long enough for the new font to load.
  await page.waitForTimeout(1500);
  expect.soft(await paragraphAtTop(page), "typeface").toBe(reading);
});

test("an unread book opens at its very start", async ({ page }) => {
  await importBook(page);
  const start = () =>
    page.evaluate(
      () => document.querySelector("iframe")!.contentWindow!.scrollY,
    );
  // Long enough for the first resize, which restores the position.
  await page.waitForTimeout(2500);
  expect(await start()).toBe(0);
  await expect(page.locator("header")).toBeInViewport();

  await page.reload();
  await expect(page.locator("iframe")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(2500);
  expect(await start()).toBe(0);
});
