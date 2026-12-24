import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { useDocumentTitle } from "../use-document-title";

it("puts the screen's name before the app's", () => {
  const { rerender } = renderHook(({ title }) => useDocumentTitle(title), {
    initialProps: { title: undefined as string | undefined },
  });
  expect(document.title).toBe("Librune");

  rerender({ title: "Settings" });
  expect(document.title).toBe("Settings · Librune");
});
