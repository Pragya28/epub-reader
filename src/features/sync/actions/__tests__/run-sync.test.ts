import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadLibrary } from "@/features/library/actions/load-library";
import { writeCredentials } from "@/services/sync/sync-credentials";
import {
  ApiError,
  NetworkError,
  PartialMergeError,
} from "@/services/sync/sync-errors";
import { recoverSync, startSync } from "@/services/sync/sync-run";

import { syncStore } from "../../store/sync-store";
import { answerConflicts, resync, syncNow } from "../run-sync";

vi.mock("@/services/sync/sync-run");
vi.mock("@/features/library/actions/load-library");

const credentials = {
  userId: "u1",
  keyCode: "KEY",
  token: "t",
  lastSyncedAt: null,
};
const conflict = {
  localId: "b1",
  title: "Emma",
  localChapter: 1,
  localTotal: 9,
  backupChapter: 4,
  backupTotal: 9,
};

const finish = vi.fn<(resolutions: unknown) => Promise<void>>();

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  writeCredentials(credentials);
  syncStore.setState({ inProgress: false, conflicts: null });
  syncStore.getState().refresh();
  vi.mocked(startSync).mockResolvedValue({ conflicts: [], finish });
  vi.mocked(recoverSync).mockResolvedValue({ conflicts: [], finish });
  finish.mockImplementation(async () =>
    writeCredentials({
      ...credentials,
      lastSyncedAt: new Date().toISOString(),
      deviceCount: 2,
    }),
  );
});

describe("syncNow", () => {
  it("syncs, reloads the library and shows the new device count", async () => {
    expect(await syncNow()).toBe(true);
    expect(finish).toHaveBeenCalledWith(new Map());
    expect(loadLibrary).toHaveBeenCalledTimes(1);
    expect(syncStore.getState()).toMatchObject({
      status: "healthy",
      deviceCount: 2,
      inProgress: false,
    });
  });

  it("waits for the user's choices, then finishes with them", async () => {
    vi.mocked(startSync).mockResolvedValue({ conflicts: [conflict], finish });
    const sync = syncNow();
    await vi.waitFor(() =>
      expect(syncStore.getState().conflicts).toEqual([conflict]),
    );
    expect(finish).not.toHaveBeenCalled();
    expect(syncStore.getState().inProgress).toBe(true);

    const choices = new Map([["b1", "take-backup" as const]]);
    answerConflicts(choices);
    expect(await sync).toBe(true);
    expect(finish).toHaveBeenCalledWith(choices);
    expect(syncStore.getState().conflicts).toBeNull();
  });

  it("merges and uploads nothing when the user cancels", async () => {
    vi.mocked(startSync).mockResolvedValue({ conflicts: [conflict], finish });
    const sync = syncNow();
    await vi.waitFor(() =>
      expect(syncStore.getState().conflicts).not.toBeNull(),
    );
    answerConflicts(null);
    expect(await sync).toBe(false);
    expect(finish).not.toHaveBeenCalled();
    expect(loadLibrary).not.toHaveBeenCalled();
    expect(syncStore.getState()).toMatchObject({
      conflicts: null,
      inProgress: false,
      lastSyncedAt: null,
    });

    vi.mocked(startSync).mockResolvedValue({ conflicts: [], finish });
    expect(await syncNow()).toBe(true);
  });

  it("refuses a second press while one is running", async () => {
    const first = syncNow();
    await expect(syncNow()).rejects.toThrow("already running");
    await first;
    expect(startSync).toHaveBeenCalledTimes(1);
  });

  it("switches to expired when the server says so", async () => {
    vi.mocked(startSync).mockRejectedValueOnce(new ApiError("token_expired"));
    await expect(syncNow()).rejects.toThrow();
    expect(syncStore.getState()).toMatchObject({
      status: "expired",
      inProgress: false,
    });
  });

  it("switches to expired when the token lapses before the upload", async () => {
    finish.mockRejectedValueOnce(new ApiError("token_expired"));
    await expect(syncNow()).rejects.toThrow();
    expect(syncStore.getState().status).toBe("expired");
  });

  it.each([new PartialMergeError(1), new NetworkError()])(
    "reloads the library when finishing fails with %s",
    async (error) => {
      finish.mockRejectedValueOnce(error);
      await expect(syncNow()).rejects.toBe(error);
      expect(loadLibrary).toHaveBeenCalledTimes(1);
      expect(syncStore.getState()).toMatchObject({
        status: "healthy",
        inProgress: false,
        lastSyncedAt: null,
      });
    },
  );
});

describe("resync", () => {
  it("recovers an expired device", async () => {
    syncStore.getState().markExpired();
    expect(await resync()).toBe(true);
    expect(startSync).not.toHaveBeenCalled();
    expect(syncStore.getState().status).toBe("healthy");
  });

  it("stays expired when the server no longer knows the device", async () => {
    syncStore.getState().markExpired();
    vi.mocked(recoverSync).mockRejectedValueOnce(
      new ApiError("invalid_credentials"),
    );
    await expect(resync()).rejects.toMatchObject({
      code: "invalid_credentials",
    });
    expect(syncStore.getState().status).toBe("expired");
  });
});
