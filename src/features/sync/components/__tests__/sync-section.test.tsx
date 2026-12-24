import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { notify } from "@/components/toast/toast";
import { writeCredentials } from "@/services/sync/sync-credentials";
import { ApiError } from "@/services/sync/sync-errors";

import { createInvite } from "../../actions/create-invite";
import { setUpNewUser } from "../../actions/join-sync";
import { answerConflicts, resync, syncNow } from "../../actions/run-sync";
import { syncStore } from "../../store/sync-store";
import { SyncSection } from "../sync-section";

vi.mock("../../actions/create-invite");
vi.mock("../../actions/join-sync");
vi.mock("../../actions/run-sync", () => ({
  syncNow: vi.fn(),
  resync: vi.fn(),
  answerConflicts: vi.fn(),
}));
vi.mock("@/components/toast/toast", () => ({
  notify: { success: vi.fn(), error: vi.fn() },
}));

const SYNCED_AT = "2026-12-20T10:00:00.000Z";
const button = (name: string) => screen.getByRole("button", { name });

describe("SyncSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    syncStore.setState({
      status: "healthy",
      userId: "user-1",
      lastSyncedAt: SYNCED_AT,
      deviceCount: 2,
      inProgress: false,
      conflicts: null,
    });
  });

  it("offers setup and joining when sync is not set up", () => {
    syncStore.setState({ status: "unregistered", userId: null });
    render(<SyncSection />);

    expect(button("Set up sync")).toBeInTheDocument();
    expect(button("I already use sync on another device")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull();
  });

  it("shows the last sync and copies the user id when healthy", async () => {
    const user = userEvent.setup();
    render(<SyncSection />);

    const time = new Date(SYNCED_AT).toLocaleString();
    expect(
      screen.getByText(`Last synced at ${time} across 2 devices`),
    ).toBeInTheDocument();

    await user.click(button("Copy user ID"));
    expect(await navigator.clipboard.readText()).toBe("user-1");
  });

  it("says so when the device has never synced", () => {
    syncStore.setState({ lastSyncedAt: null, deviceCount: null });
    render(<SyncSection />);

    expect(screen.getByText("Not synced yet")).toBeInTheDocument();
  });

  it("offers only Resync when expired", async () => {
    vi.mocked(resync).mockResolvedValue(true);
    syncStore.setState({ status: "expired" });
    render(<SyncSection />);

    expect(screen.getByText(/Sync hasn't worked since/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull();

    await userEvent.click(button("Resync"));
    expect(resync).toHaveBeenCalledOnce();
    expect(notify.success).toHaveBeenCalledWith("Library synced");
  });

  it("reports a failed sync, and stays quiet about a cancelled one", async () => {
    render(<SyncSection />);

    vi.mocked(syncNow).mockResolvedValueOnce(false);
    await userEvent.click(button("Sync now"));
    expect(notify.success).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();

    vi.mocked(syncNow).mockRejectedValueOnce(new ApiError("server_error"));
    await userEvent.click(button("Sync now"));
    expect(notify.error).toHaveBeenCalledOnce();
  });

  it("asks for an invite code only when the server wants one", async () => {
    syncStore.setState({ status: "unregistered", userId: null });
    vi.mocked(setUpNewUser).mockResolvedValueOnce(null);
    render(<SyncSection />);
    expect(screen.queryByLabelText("Invite code")).toBeNull();

    await userEvent.click(button("Set up sync"));
    expect(setUpNewUser).toHaveBeenCalledWith();
    expect(screen.getByLabelText("Invite code")).toHaveFocus();

    await userEvent.click(button("Cancel"));
    expect(button("Set up sync")).toBeInTheDocument();
  });

  it("shows the new key after setup, and syncs once it is saved", async () => {
    syncStore.setState({ status: "unregistered", userId: null });
    vi.mocked(setUpNewUser).mockResolvedValueOnce("NEW-KEY");
    render(<SyncSection />);

    await userEvent.click(button("Set up sync"));
    expect(screen.getByText("NEW-KEY")).toBeInTheDocument();
    expect(syncNow).not.toHaveBeenCalled();

    await userEvent.click(button("I've saved it"));
    expect(screen.queryByText("NEW-KEY")).toBeNull();
    expect(syncNow).toHaveBeenCalledOnce();
  });

  it("shows the stored key only when asked, without syncing", async () => {
    writeCredentials({
      userId: "user-1",
      keyCode: "OLD-KEY",
      token: "t",
      lastSyncedAt: SYNCED_AT,
    });
    render(<SyncSection />);
    expect(screen.queryByText("OLD-KEY")).toBeNull();

    await userEvent.click(button("Show encryption key"));
    expect(screen.getByText("OLD-KEY")).toBeInTheDocument();

    await userEvent.click(button("Close"));
    expect(syncNow).not.toHaveBeenCalled();
  });

  it("creates an invite when asked, and forgets it once closed", async () => {
    vi.mocked(createInvite).mockResolvedValueOnce({
      code: "WXYZ-1234",
      expiresAt: "2026-12-28T10:00:00.000Z",
    });
    render(<SyncSection />);
    expect(createInvite).not.toHaveBeenCalled();

    await userEvent.click(button("Invite someone"));
    expect(screen.getByText("WXYZ-1234")).toBeInTheDocument();

    await userEvent.click(button("Close"));
    expect(screen.queryByText("WXYZ-1234")).toBeNull();
  });

  it("reports a failed invite without opening the dialog", async () => {
    vi.mocked(createInvite).mockRejectedValueOnce(new ApiError("server_error"));
    render(<SyncSection />);

    await userEvent.click(button("Invite someone"));
    expect(notify.error).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("opens the join form, user id filled, when the server forgot the device", async () => {
    vi.mocked(syncNow).mockRejectedValueOnce(
      new ApiError("invalid_credentials"),
    );
    render(<SyncSection />);

    await userEvent.click(button("Sync now"));
    expect(screen.getByLabelText("User ID")).toHaveValue("user-1");
    expect(screen.getByLabelText("Encryption key")).toHaveFocus();
  });

  it("disables Sync now while an operation runs", () => {
    syncStore.setState({ inProgress: true });
    render(<SyncSection />);

    expect(button("Sync now")).toHaveAttribute("aria-disabled", "true");
  });

  it("asks about conflicts, and cancelling answers with null", async () => {
    syncStore.setState({
      conflicts: [
        {
          localId: "book-1",
          title: "Emma",
          localChapter: 1,
          localTotal: 10,
          backupChapter: 4,
          backupTotal: 10,
        },
      ],
    });
    render(<SyncSection />);

    expect(
      screen.getByRole("radio", {
        name: "Use the synced position — chapter 5 of 10",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/backup/i)).toBeNull();

    await userEvent.click(button("Cancel"));
    expect(answerConflicts).toHaveBeenCalledWith(null);
  });

  // Otherwise the keyboard position falls back to the top of the page.
  describe("keyboard focus", () => {
    const section = () => screen.getByRole("group", { name: "Sync" });

    it("isn't taken when the screen opens", async () => {
      render(<SyncSection />);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(document.body).toHaveFocus();
    });

    it("stays in the section when a form is cancelled", async () => {
      const user = userEvent.setup();
      syncStore.setState({ status: "unregistered", userId: null });
      render(<SyncSection />);
      await user.click(button("I already use sync on another device"));
      await user.click(button("Cancel"));
      await waitFor(() => expect(section()).toHaveFocus());
    });

    it("moves to Sync now once a new key is saved", async () => {
      const user = userEvent.setup();
      syncStore.setState({ status: "unregistered", userId: null });
      vi.mocked(setUpNewUser).mockImplementation(async () => {
        syncStore.setState({ status: "healthy", userId: "user-1" });
        return "ABCD-EFGH";
      });
      render(
        <>
          <button>Used earlier</button>
          <SyncSection />
        </>,
      );
      await user.click(button("Used earlier"));
      await user.click(button("Set up sync"));
      await user.click(
        await screen.findByRole("button", { name: "I've saved it" }),
      );
      await waitFor(() => expect(button("Sync now")).toHaveFocus());
    });

    it("stays in the section when the device expires", async () => {
      const user = userEvent.setup();
      render(<SyncSection />);
      await user.click(button("Sync now"));
      act(() => syncStore.setState({ status: "expired" }));
      await waitFor(() => expect(section()).toHaveFocus());
    });

    it("stays on Sync now while it runs", async () => {
      const user = userEvent.setup();
      render(<SyncSection />);
      await user.click(button("Sync now"));
      act(() => syncStore.setState({ inProgress: true }));
      // jsdom leaves focus on a disabled button, which browsers don't.
      expect(button("Sync now")).not.toBeDisabled();
      expect(button("Sync now")).toHaveFocus();
    });
  });
});
