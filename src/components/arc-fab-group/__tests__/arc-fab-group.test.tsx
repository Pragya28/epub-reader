import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { ArcFabGroup } from "../arc-fab-group";

it("can be used with the keyboard alone", async () => {
  const importOne = vi.fn();
  const createCollection = vi.fn();
  const user = userEvent.setup();
  render(
    <ArcFabGroup
      icon="+"
      activeIcon="x"
      ariaLabel="Add"
      actions={[
        { id: "one", label: "Import", icon: "i", onClick: importOne },
        { id: "two", label: "Create", icon: "c", onClick: createCollection },
      ]}
    />,
  );
  const open = async () => {
    screen.getByRole("button", { name: "Add" }).focus();
    await user.keyboard("{Enter}");
  };

  await open();
  expect(screen.getByRole("button", { name: "Import" })).toHaveFocus();
  await user.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
  expect(importOne).not.toHaveBeenCalled();

  await open();
  await user.tab();
  expect(screen.getByRole("button", { name: "Create" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(createCollection).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
});
