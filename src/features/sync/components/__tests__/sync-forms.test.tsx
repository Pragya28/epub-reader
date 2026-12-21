import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { notify } from "@/components/toast/toast";
import { KeyCodeError } from "@/services/backup/encryption-key-code";
import { backupStore } from "@/features/library/store/backup-store";
import { ApiError, NetworkError } from "@/services/sync/sync-errors";

import { joinExistingUser, setUpNewUser } from "../../actions/join-sync";
import { syncStore } from "../../store/sync-store";
import { InviteForm, JoinForm } from "../sync-forms";

vi.mock("../../actions/join-sync");
vi.mock("@/components/toast/toast", () => ({
  notify: { success: vi.fn(), error: vi.fn() },
}));

beforeEach(() => {
  vi.resetAllMocks();
  syncStore.setState({ inProgress: false });
  backupStore.setState(backupStore.getInitialState());
});

describe("InviteForm", () => {
  it("sends the code and shows a refusal beside the field", async () => {
    vi.mocked(setUpNewUser).mockRejectedValueOnce(
      new ApiError("invite_invalid"),
    );
    const onSetUp = vi.fn();
    render(<InviteForm onSetUp={onSetUp} onCancel={vi.fn()} />);

    const field = screen.getByLabelText("Invite code");
    await userEvent.type(field, "ABCD{Enter}");

    expect(setUpNewUser).toHaveBeenCalledWith("ABCD");
    expect(screen.getByRole("alert")).toHaveTextContent(/isn't valid/);
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(/isn't valid/);

    vi.mocked(setUpNewUser).mockResolvedValueOnce("KEY-CODE");
    await userEvent.type(field, "{Enter}");
    expect(onSetUp).toHaveBeenCalledWith("KEY-CODE");
  });
});

describe("JoinForm", () => {
  const onJoined = vi.fn();

  async function join() {
    render(<JoinForm userId={null} onJoined={onJoined} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("User ID"), "u1");
    await userEvent.type(screen.getByLabelText("Encryption key"), "KEY");
    await userEvent.click(screen.getByRole("button", { name: "Join" }));
  }

  it("joins, then reports the first sync", async () => {
    vi.mocked(joinExistingUser).mockImplementation(async (_id, _key, done) => {
      done?.();
      return true;
    });
    await join();

    expect(joinExistingUser).toHaveBeenCalledWith(
      "u1",
      "KEY",
      expect.any(Function),
    );
    expect(onJoined).toHaveBeenCalledOnce();
    expect(notify.success).toHaveBeenCalledWith("Library synced");
  });

  it("can't join while a backup runs", async () => {
    backupStore.setState({ exporting: true });
    await join();
    await userEvent.type(screen.getByLabelText("Encryption key"), "{Enter}");

    expect(joinExistingUser).not.toHaveBeenCalled();
  });

  it("shows a mistyped key beside the key field", async () => {
    vi.mocked(joinExistingUser).mockRejectedValueOnce(
      new KeyCodeError("That key has a typo."),
    );
    await join();

    expect(screen.getByLabelText("Encryption key")).toHaveAccessibleDescription(
      "That key has a typo.",
    );
    expect(screen.getByLabelText("User ID")).toBeValid();
  });

  it("doesn't say which value is wrong, and keeps what was typed", async () => {
    vi.mocked(joinExistingUser).mockRejectedValueOnce(
      new ApiError("registration_rejected"),
    );
    await join();

    expect(screen.getByRole("alert")).toHaveTextContent(
      /user ID or encryption key is wrong/,
    );
    expect(screen.getByLabelText("User ID")).toHaveValue("u1");
    expect(screen.getByLabelText("Encryption key")).toHaveValue("KEY");
    expect(notify.error).not.toHaveBeenCalled();
  });

  it("uses a toast when only the first sync fails", async () => {
    vi.mocked(joinExistingUser).mockImplementation(async (_id, _key, done) => {
      done?.();
      throw new NetworkError();
    });
    await join();

    expect(onJoined).toHaveBeenCalledOnce();
    expect(notify.error).toHaveBeenCalledWith(
      expect.stringMatching(/connection dropped/),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
