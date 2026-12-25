import { expect, test } from "@playwright/test";

// The banner shows on iPhone without waiting for the browser to offer an
// install, so this only has to look like one.
test.use({
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
});

test("the install banner can be dismissed", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "librune-pwa",
      JSON.stringify({ state: { firstImportDone: true }, version: 0 }),
    ),
  );
  await page.goto("/library");

  const dismiss = page.getByRole("button", { name: "Dismiss install prompt" });
  // A real click, which fails if the + button covers it.
  await dismiss.click({ timeout: 5000 });
  await expect(dismiss).toHaveCount(0);
});
