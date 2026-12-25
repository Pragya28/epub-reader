import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExportForm } from "../export-form";

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/toast/toast", () => ({ notify }));

beforeEach(() => vi.clearAllMocks());

function setup(saved = true) {
  const onExport = vi.fn().mockResolvedValue(saved);
  render(<ExportForm exporting={false} disabled={false} onExport={onExport} />);
  return { onExport, user: userEvent.setup() };
}

const checkbox = () =>
  screen.getByRole("checkbox", { name: "Encrypt with a passphrase" });
const exportButton = () => screen.getByRole("button", { name: "Export" });
const passphrase = () => screen.getByLabelText<HTMLInputElement>("Passphrase");
const confirmation = () => screen.getByLabelText("Confirm passphrase");

describe("ExportForm", () => {
  it("exports without a passphrase by default", async () => {
    const { onExport, user } = setup();
    expect(checkbox()).not.toBeChecked();
    expect(screen.queryByLabelText("Passphrase")).not.toBeInTheDocument();

    await user.click(exportButton());

    expect(onExport).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("warns that a forgotten passphrase can't be recovered", async () => {
    const { user } = setup();
    await user.click(checkbox());
    expect(screen.getByText(/can't be recovered/)).toBeInTheDocument();
  });

  it("suggests a new passphrase each time", async () => {
    const { user } = setup();
    await user.click(checkbox());
    const first = passphrase().value;
    expect(first).toMatch(/^[a-km-np-z2-9]{4}(-[a-km-np-z2-9]{4}){2}$/);

    await user.click(checkbox());
    await user.click(checkbox());
    expect(passphrase().value).not.toBe(first);
  });

  it("exports with the suggestion once it is confirmed, then clears it", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    const suggested = passphrase().value;
    await user.type(confirmation(), suggested);
    await user.click(exportButton());

    expect(onExport).toHaveBeenCalledExactlyOnceWith(suggested);
    expect(checkbox()).not.toBeChecked();
    expect(screen.queryByLabelText("Passphrase")).not.toBeInTheDocument();
  });

  it("exports with the user's own passphrase instead", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    await user.clear(passphrase());
    await user.type(passphrase(), "correct horse");
    await user.type(confirmation(), "correct horse");
    await user.click(exportButton());

    expect(onExport).toHaveBeenCalledExactlyOnceWith("correct horse");
  });

  it("copies the passphrase", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    await user.click(screen.getByRole("button", { name: "Copy passphrase" }));

    expect(await navigator.clipboard.readText()).toBe(passphrase().value);
    expect(notify.success).toHaveBeenCalledWith("Passphrase copied");
    expect(onExport).not.toHaveBeenCalled();
  });

  it("says so when the clipboard is refused", async () => {
    const { user } = setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new Error("denied"),
    );
    await user.click(checkbox());
    await user.click(screen.getByRole("button", { name: "Copy passphrase" }));

    expect(notify.error).toHaveBeenCalledOnce();
    expect(notify.success).not.toHaveBeenCalled();
  });

  it("accepts a pasted confirmation", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    const suggested = passphrase().value;
    await user.click(confirmation());
    await user.paste(suggested);
    await user.click(exportButton());

    expect(onExport).toHaveBeenCalledExactlyOnceWith(suggested);
  });

  it("keeps the passphrase when the export fails", async () => {
    const { user } = setup(false);
    await user.click(checkbox());
    const suggested = passphrase().value;
    await user.type(confirmation(), suggested);
    await user.click(exportButton());

    expect(passphrase()).toHaveValue(suggested);
  });

  it("doesn't export when the two passphrases differ", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    await user.type(confirmation(), "abd");
    await user.click(exportButton());

    expect(onExport).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The passphrases don't match.",
    );
    expect(confirmation()).toBeInvalid();
  });

  it("doesn't export with an empty passphrase", async () => {
    const { onExport, user } = setup();
    await user.click(checkbox());
    await user.clear(passphrase());
    await user.click(exportButton());
    expect(onExport).not.toHaveBeenCalled();
  });

  it("moves focus to Export once the passphrase fields are gone", async () => {
    const { user } = setup();
    await user.click(checkbox());
    await user.type(confirmation(), `${passphrase().value}{Enter}`);
    expect(exportButton()).toHaveFocus();
  });

  it("doesn't export with Enter while other work runs", async () => {
    const onExport = vi.fn().mockResolvedValue(true);
    const form = (disabled: boolean) => (
      <ExportForm exporting={false} disabled={disabled} onExport={onExport} />
    );
    const user = userEvent.setup();
    const { rerender } = render(form(false));
    await user.click(checkbox());
    const suggested = passphrase().value;
    await user.type(confirmation(), suggested);
    rerender(form(true));
    await user.type(confirmation(), "{Enter}");
    expect(onExport).not.toHaveBeenCalled();
  });
});
