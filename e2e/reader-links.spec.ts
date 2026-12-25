import { expect, test, type Page } from "@playwright/test";

import { importBook } from "./import-book";

/** Focuses the first link of a kind in the book, as Tab would. */
function focusLink(page: Page, kind: "note" | "external") {
  return page.evaluate((kind) => {
    const frame = document.querySelector("iframe")!;
    const link = [
      ...frame.contentDocument!.querySelectorAll<HTMLAnchorElement>("a[href]"),
    ].find((a) => {
      const href = a.getAttribute("href")!;
      const external = /^https?:/.test(href);
      return kind === "external" ? external : !external && href.includes("#");
    })!;
    link.scrollIntoView({ block: "center" });
    frame.focus();
    link.focus();
    return link.getAttribute("href");
  }, kind);
}

/** The focused element in the book, or null when focus is outside it. */
function focusInBook(page: Page) {
  return page.evaluate(() => {
    if (document.activeElement?.tagName !== "IFRAME") return null;
    const { activeElement } =
      document.querySelector("iframe")!.contentDocument!;
    return {
      tag: activeElement?.tagName,
      href: activeElement?.getAttribute("href"),
      top: Math.round(activeElement?.getBoundingClientRect().top ?? -1),
    };
  });
}

test("links in a book can be seen and followed by keyboard", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await importBook(page, "valid-book-2.epub", "Moby Dick; Or, The Whale");
  await page.waitForTimeout(1500);

  // This book marks links by colour alone, which the reader replaces.
  const plain = await page.evaluate(
    () =>
      [
        ...document
          .querySelector("iframe")!
          .contentDocument!.querySelectorAll("a[href]"),
      ].filter((a) => getComputedStyle(a).textDecorationLine !== "underline")
        .length,
  );
  expect(plain).toBe(0);

  // Closing the external link dialog returns to the link.
  const external = await focusLink(page, "external");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await focusInBook(page))?.href).toBe(external);

  // Following a note moves focus to it, and Back returns to the link.
  const note = await focusLink(page, "note");
  await page.keyboard.press("Enter");
  const back = page.getByRole("button", {
    name: "Return to previous position",
  });
  await expect(back).toBeVisible();
  await expect
    .poll(async () => {
      const focus = await focusInBook(page);
      return focus && focus.href !== note && Math.abs(focus.top) < 5;
    })
    .toBe(true);

  // The footer comes up on a tap, and must not cover the button.
  const { width, height } = page.viewportSize()!;
  await page.mouse.click(width / 2, height / 2);
  await expect(page.getByLabel("Next chapter")).toBeInViewport();
  await back.click({ timeout: 5000 });
  await expect(back).toHaveCount(0);
  await expect.poll(async () => (await focusInBook(page))?.href).toBe(note);
});

test("the footer leaves the last line of a series book in view", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await importBook(page, "series-2.epub", "The Marvelous Land of Oz");
  await importBook(page, "series-1.epub", "The Wonderful Wizard of Oz");
  const next = page.getByRole("button", { name: "Next chapter" });
  const position = page.locator("footer p").first();
  await expect(position).toContainText(/\d+ of \d+/i);
  const last = Number((await position.innerText()).match(/\d+$/)![0]);
  // Not one press per chapter: several short ones can share a screen.
  await expect(async () => {
    await next.dispatchEvent("click");
    await expect(position).toHaveText(new RegExp(`^${last} of`, "i"), {
      timeout: 200,
    });
  }).toPass({ timeout: 40_000, intervals: [50] });

  const toEnd = () =>
    page.evaluate(() => {
      const { contentWindow } = document.querySelector("iframe")!;
      contentWindow!.scrollTo(
        0,
        contentWindow!.document.documentElement.scrollHeight,
      );
    });
  await toEnd();
  const nextBook = page.getByRole("button", { name: /^Next book/ });
  await expect(nextBook).toBeVisible();
  await toEnd();
  await page.waitForTimeout(500);
  // Still offered: making room for it must not count as leaving the end.
  await expect(nextBook).toBeVisible();

  const gap = await page.evaluate(() => {
    const book = document.querySelector("iframe")!.contentDocument!;
    const text = book.createTreeWalker(book.body, NodeFilter.SHOW_TEXT);
    const range = book.createRange();
    let bottom = 0;
    while (text.nextNode()) {
      if (!text.currentNode.textContent!.trim()) continue;
      range.selectNodeContents(text.currentNode);
      bottom = Math.max(bottom, range.getBoundingClientRect().bottom);
    }
    return (
      document.querySelector("footer")!.getBoundingClientRect().top - bottom
    );
  });
  expect(gap).toBeGreaterThan(0);
});
