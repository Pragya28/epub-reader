import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EncryptionKeyDialog } from "../encryption-key-dialog";

function setup(mustSave: boolean) {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(
    <EncryptionKeyDialog
      keyCode="ABCD-EFGH"
      mustSave={mustSave}
      onClose={onClose}
    />,
  );
  return { user, onClose };
}

const button = (name: string) => screen.getByRole("button", { name });

describe("EncryptionKeyDialog", () => {
  it("after setup, closes only through the button", async () => {
    const { user, onClose } = setup(true);
    expect(screen.getByText("ABCD-EFGH")).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      /can't be recovered/,
    );

    await user.keyboard("{Escape}");
    await user.click(document.body);
    expect(onClose).not.toHaveBeenCalled();

    await user.click(button("I've saved it"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes with Escape when only viewing the key", async () => {
    const { user, onClose } = setup(false);
    expect(button("Close")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("says when the key was copied", async () => {
    const { user } = setup(true);
    await user.click(button("Copy key"));

    expect(await navigator.clipboard.readText()).toBe("ABCD-EFGH");
    expect(screen.getByRole("status")).toHaveTextContent("Copied the key.");
  });

  it("says how to copy by hand when the clipboard is refused", async () => {
    const { user } = setup(true);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new Error("denied"),
    );
    await user.click(button("Copy key"));

    expect(screen.getByRole("status")).toHaveTextContent(/copy it yourself/);
  });
});
