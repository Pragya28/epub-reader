import { expect, test } from "@playwright/test";

// WCAG 2.4.11: the sticky header must not cover the focused control. Needs a
// real browser, since jsdom has no layout or scrolling.
for (const textSize of ["100%", "200%"]) {
  test(`the Settings header never covers focus at ${textSize} text`, async ({
    page,
  }) => {
    await page.goto("/settings");
    await page.addStyleTag({
      content: `html { font-size: ${textSize} !important; }`,
    });
    await page.getByRole("button", { name: "Import", exact: true }).focus();

    const covered: string[] = [];
    let visited = 0;
    for (; visited < 60; visited++) {
      await page.keyboard.press("Shift+Tab");
      const focused = await page.evaluate(async () => {
        // The browser scrolls to the control before the next frame.
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const element = document.activeElement as HTMLElement;
        const header = document.querySelector("header")!;
        return {
          inHeader: header.contains(element),
          name: element.getAttribute("aria-label") ?? element.innerText,
          gap:
            element.getBoundingClientRect().top -
            header.getBoundingClientRect().bottom,
        };
      });
      if (focused.inHeader) break;
      if (focused.gap < 0) covered.push(`${focused.name}: ${focused.gap}`);
    }

    expect(covered).toEqual([]);
    // Reached the header by way of the controls, not by running out of steps.
    expect(visited).toBeGreaterThan(15);
    expect(visited).toBeLessThan(60);
  });
}
