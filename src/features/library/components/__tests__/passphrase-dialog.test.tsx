import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PassphraseDialog } from "../passphrase-dialog";

function setup(onUnlock = vi.fn().mockResolvedValue(true)) {
  const onCancel = vi.fn();
  render(<PassphraseDialog onUnlock={onUnlock} onCancel={onCancel} />);
  return { onUnlock, onCancel, user: userEvent.setup() };
}

const field = () => screen.getByLabelText("Passphrase");
const unlock = () => screen.getByRole("button", { name: "Unlock" });

describe("PassphraseDialog", () => {
  it("submits the passphrase with Enter", async () => {
    const { onUnlock, user } = setup();
    await user.type(field(), "correct horse{Enter}");
    expect(onUnlock).toHaveBeenCalledExactlyOnceWith("correct horse");
  });

  it("stays open with a message after a wrong passphrase", async () => {
    const { user } = setup(vi.fn().mockResolvedValue(false));
    await user.type(field(), "wrong");
    await user.click(unlock());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wrong passphrase, or the file is damaged. Try again.",
    );
    expect(field()).toHaveValue("wrong");
    expect(field()).toBeInvalid();
  });

  it("doesn't submit an empty passphrase", async () => {
    const { onUnlock, user } = setup();
    await user.click(unlock());
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it("ignores a second submit while the first is being checked", async () => {
    const { onUnlock, user } = setup(
      vi.fn(() => new Promise<boolean>(() => {})),
    );
    await user.type(field(), "x{Enter}{Enter}");
    expect(onUnlock).toHaveBeenCalledOnce();
  });

  it("cancels with the button or Escape", async () => {
    const { onCancel, user } = setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
