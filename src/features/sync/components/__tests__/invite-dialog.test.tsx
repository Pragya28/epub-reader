import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { InviteDialog } from "../invite-dialog";

it("shows the code and when it lapses, copies code or link, and closes", async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const expiresAt = "2026-12-28T10:00:00.000Z";
  render(
    <InviteDialog
      invite={{ code: "WXYZ-1234", expiresAt }}
      onClose={onClose}
    />,
  );

  expect(screen.getByText("WXYZ-1234")).toBeInTheDocument();
  expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
    expect.stringContaining(new Date(expiresAt).toLocaleString()),
  );

  await user.click(screen.getByRole("button", { name: "Copy invite code" }));
  expect(await navigator.clipboard.readText()).toBe("WXYZ-1234");
  expect(screen.getByRole("status")).toHaveTextContent(
    "Copied the invite code.",
  );

  await user.click(screen.getByRole("button", { name: "Copy invite link" }));
  expect(await navigator.clipboard.readText()).toBe(
    `${window.location.origin}/invite#invite=WXYZ-1234`,
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Copied the invite link.",
  );

  await user.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalledOnce();
});
