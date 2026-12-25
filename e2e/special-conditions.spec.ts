import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { importBook } from "./import-book";

const INVALID_BOOK = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/tests/fixtures/invalid.epub",
);

/** A picture of a control and the space around it, where its focus ring is. */
async function picture(page: Page, control: Locator): Promise<string> {
  await control.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const box = (await control.boundingBox())!;
  const image = await page.screenshot({
    clip: {
      x: box.x - 6,
      y: box.y - 6,
      width: box.width + 12,
      height: box.height + 12,
    },
  });
  return image.toString("base64");
}

test.describe("high contrast", () => {
  test.use({ contextOptions: { forcedColors: "active" } });

  test("state and focus can be seen", async ({ page }) => {
    await page.goto("/settings");
    expect(
      await page.evaluate(() => matchMedia("(forced-colors: active)").matches),
    ).toBe(true);
    const system = page.getByRole("button", { name: "System", exact: true });
    const light = page.getByRole("button", { name: "Light", exact: true });
    const toggle = page.getByRole("switch").first();
    const background = (control: Locator) =>
      control.evaluate((el) => getComputedStyle(el).backgroundColor);

    await expect(toggle).toBeVisible();
    expect.soft(await background(system)).not.toBe(await background(light));

    const on = await picture(page, toggle);
    // Not click(), which would leave the pointer and focus on it.
    await toggle.dispatchEvent("click");
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect.soft(await picture(page, toggle), "switch off").not.toBe(on);

    for (const control of [light, toggle, page.getByRole("checkbox")]) {
      const before = await picture(page, control);
      await control.focus();
      await page.keyboard.press("Shift");
      const after = await picture(page, control);
      expect.soft(after, `focus on ${control}`).not.toBe(before);
    }
  });
});

test("a failed import keeps keyboard focus", async ({ page }) => {
  await page.goto("/library");
  const add = page.getByRole("button", { name: "Add to library" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Import Book" })).toBeFocused();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.keyboard.press("Enter"),
  ]);
  await chooser.setFiles(INVALID_BOOK);

  await expect(page.getByText(/Couldn't import "invalid.epub"/)).toBeVisible({
    timeout: 15_000,
  });
  await expect(add).toBeFocused();
});

test("the reader's header leaves the start of a book clear at 200% text", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () =>
      document.documentElement.style.setProperty(
        "font-size",
        "200%",
        "important",
      ),
    ),
  );
  // Long enough a title to wrap, which makes the header taller.
  await importBook(page, "valid-book-2.epub", "Moby Dick; Or, The Whale");
  await page.waitForTimeout(1500);

  const gap = await page.evaluate(() => {
    const book = document.querySelector("iframe")!;
    book.contentWindow!.scrollTo(0, 0);
    const start = book
      .contentDocument!.querySelector("section")!
      .getBoundingClientRect().top;
    return (
      start - document.querySelector("header")!.getBoundingClientRect().bottom
    );
  });
  expect(gap).toBeGreaterThanOrEqual(0);
});

test.describe("a phone held sideways", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("leaves room for the content", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("button", { name: "Import", exact: true }).focus();
    await expect(page.locator("header")).not.toBeInViewport();

    await importBook(page);
    await page
      .getByRole("button", { name: "Reading preferences" })
      .dispatchEvent("click");
    const sheet = page.getByRole("dialog", { name: "Reading Preferences" });
    for (const setting of ["font size", "line height"]) {
      await expect(
        sheet.getByRole("button", { name: `Increase ${setting}` }),
      ).toBeInViewport({ ratio: 1 });
    }
  });
});
