import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { notify } from "@/components/toast/toast";
import { ApiError } from "@/services/sync/sync-errors";

import { answerConflicts, resync, syncNow } from "../../actions/run-sync";
import { syncStore } from "../../store/sync-store";
import { SyncSection } from "../sync-section";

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

  it("disables Sync now while an operation runs", () => {
    syncStore.setState({ inProgress: true });
    render(<SyncSection />);

    expect(button("Sync now")).toBeDisabled();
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

    await userEvent.click(button("Cancel"));
    expect(answerConflicts).toHaveBeenCalledWith(null);
  });
});
