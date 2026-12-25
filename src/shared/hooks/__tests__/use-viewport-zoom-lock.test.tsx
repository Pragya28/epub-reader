import { renderHook } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { useViewportZoomLock } from "../use-viewport-zoom-lock";

function renderAt(pathname: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[pathname]}>{children}</MemoryRouter>
  );
  return renderHook(() => useViewportZoomLock(), { wrapper });
}

function viewportContent() {
  return document
    .querySelector('meta[name="viewport"]')
    ?.getAttribute("content");
}

describe("useViewportZoomLock", () => {
  beforeEach(() => {
    document.head.querySelector('meta[name="viewport"]')?.remove();
    const meta = document.createElement("meta");
    meta.name = "viewport";
    meta.content = "width=device-width, initial-scale=1.0";
    document.head.appendChild(meta);
  });

  it.each([
    "/library",
    "/library/shelves",
    "/library/author/someone",
    "/library/series/id",
    "/library/collection/id",
  ])("locks zoom on %s", (pathname) => {
    renderAt(pathname);
    expect(viewportContent()).toContain("user-scalable=no");
  });

  it.each(["/reader/some-book-id", "/search", "/settings"])(
    "leaves zoom unlocked on %s",
    (pathname) => {
      renderAt(pathname);
      expect(viewportContent()).not.toContain("user-scalable=no");
    },
  );
});
