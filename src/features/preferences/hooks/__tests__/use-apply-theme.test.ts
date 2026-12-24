import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { preferencesStore } from "../../store/preferences-store";
import { useApplyTheme } from "../use-apply-theme";

const mediaOf = (theme: string) =>
  document.querySelector<HTMLMetaElement>(`meta[data-theme="${theme}"]`)?.media;

describe("useApplyTheme", () => {
  beforeEach(() => {
    for (const theme of ["light", "dark"]) {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.dataset.theme = theme;
      document.head.append(meta);
    }
  });

  afterEach(() => {
    document.head
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.remove());
    preferencesStore.getState().setTheme("system");
  });

  it("applies an explicit theme to the page and the browser's bars", () => {
    renderHook(() => useApplyTheme());
    act(() => preferencesStore.getState().setTheme("dark"));

    expect(document.documentElement).toHaveClass("dark");
    expect(mediaOf("dark")).toBe("all");
    expect(mediaOf("light")).toBe("not all");
  });

  it("follows the device again for System", () => {
    renderHook(() => useApplyTheme());
    act(() => preferencesStore.getState().setTheme("light"));
    act(() => preferencesStore.getState().setTheme("system"));

    expect(document.documentElement).not.toHaveClass("light");
    expect(mediaOf("dark")).toBe("(prefers-color-scheme: dark)");
    expect(mediaOf("light")).toBe("(prefers-color-scheme: light)");
  });
});
