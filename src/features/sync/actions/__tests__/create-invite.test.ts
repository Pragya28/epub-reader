import { beforeEach, describe, expect, it, vi } from "vitest";

import { invites } from "@/services/sync/sync-api";
import { writeCredentials } from "@/services/sync/sync-credentials";
import { ApiError, NetworkError } from "@/services/sync/sync-errors";

import { syncStore } from "../../store/sync-store";
import { createInvite } from "../create-invite";

vi.mock("@/services/sync/sync-api");

const invite = { code: "ABCD-EFGH", expiresAt: "2026-12-28T00:00:00.000Z" };

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  writeCredentials({
    userId: "u1",
    keyCode: "KEY",
    token: "t",
    lastSyncedAt: null,
  });
  syncStore.setState({ inProgress: false, conflicts: null });
  syncStore.getState().refresh();
});

describe("createInvite", () => {
  it("returns only the code and its expiry, and stores neither", async () => {
    vi.mocked(invites).mockResolvedValue({ ...invite, token: "rotated" });
    expect(await createInvite()).toEqual(invite);
    expect(JSON.stringify({ ...localStorage })).not.toContain(invite.code);
    expect(JSON.stringify(syncStore.getState())).not.toContain(invite.code);
    expect(syncStore.getState().inProgress).toBe(false);
  });

  it("switches to expired when the server says so", async () => {
    vi.mocked(invites).mockRejectedValue(new ApiError("token_expired"));
    await expect(createInvite()).rejects.toThrow();
    expect(syncStore.getState()).toMatchObject({
      status: "expired",
      inProgress: false,
    });
  });

  it("stays healthy when the connection drops", async () => {
    vi.mocked(invites).mockRejectedValue(new NetworkError());
    await expect(createInvite()).rejects.toBeInstanceOf(NetworkError);
    expect(syncStore.getState().status).toBe("healthy");
  });
});
