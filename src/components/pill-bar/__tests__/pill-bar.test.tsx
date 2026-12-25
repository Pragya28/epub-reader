import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { PillBar } from "../pill-bar";

describe("PillBar", () => {
  it("marks only the link for the current screen", () => {
    render(
      <MemoryRouter initialEntries={["/library/shelves"]}>
        <PillBar
          label="Sections"
          links={[
            { to: "/library", label: "Books", end: true },
            { to: "/library/shelves", label: "Shelves" },
          ]}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("navigation", { name: "Sections" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Shelves", current: "page" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Books" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("marks the chosen option and reports a new choice", async () => {
    const onChange = vi.fn();
    render(
      <PillBar
        label="Search in"
        options={[
          { value: "all", label: "Everything" },
          { value: "titles", label: "Titles" },
        ]}
        value="all"
        onChange={onChange}
      />,
    );

    expect(
      screen.getByRole("group", { name: "Search in" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Everything", pressed: true }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Titles", pressed: false }),
    );
    expect(onChange).toHaveBeenCalledWith("titles");
  });
});
