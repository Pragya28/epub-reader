import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { SearchScreen } from "../search-screen";

const noMatches: never[] = [];
const idle = {
  query: "",
  setQuery: vi.fn(),
  scope: "everything",
  setScope: vi.fn(),
  statusFilter: "all",
  setStatusFilter: vi.fn(),
  hiddenCount: 0,
  metadataMatches: noMatches,
  contentMatches: noMatches,
  resultCount: 0,
  isSearching: false,
  needsMoreInput: false,
  minQueryLength: 3,
  isLoading: false,
};
let state: Partial<typeof idle> = {};
vi.mock("@/features/library/hooks/use-search-screen", () => ({
  useSearchScreen: () => ({ ...idle, ...state }),
}));

it("announces every search state from one live region", () => {
  state = {};
  const ui = () => (
    <MemoryRouter>
      <SearchScreen />
    </MemoryRouter>
  );
  const { rerender } = render(ui());
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();

  const announced = (next: Partial<typeof idle>) => {
    state = next;
    rerender(ui());
    // Fails if a state adds a second live region or replaces this one.
    expect(screen.getByRole("status")).toBe(status);
    return status.textContent;
  };
  expect(announced({ needsMoreInput: true })).toBe(
    "Type at least 3 characters to search.",
  );
  expect(announced({ isSearching: true, isLoading: true })).toBe("Searching…");
  expect(announced({ isSearching: true, resultCount: 1 })).toBe(
    "1 result found",
  );
  expect(
    announced({ isSearching: true, resultCount: 12, hiddenCount: 2 }),
  ).toBe("12 results found · 2 hidden");
  expect(announced({ isSearching: true })).toBe("No results found");
});
