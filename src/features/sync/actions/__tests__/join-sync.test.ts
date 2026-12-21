import { beforeEach, describe, expect, it, vi } from "vitest";

import { writeCredentials } from "@/services/sync/sync-credentials";
import { ApiError, NetworkError } from "@/services/sync/sync-errors";
import { joinSync, setupSync } from "@/services/sync/sync-join";

import { syncStore } from "../../store/sync-store";
import { joinExistingUser, setUpNewUser } from "../join-sync";
import { syncNow } from "../run-sync";

vi.mock("@/services/sync/sync-join");
vi.mock("../run-sync");

const credentials = {
  userId: "u1",
  keyCode: "KEY",
  token: "t",
  lastSyncedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  syncStore.setState({ inProgress: false, conflicts: null });
  syncStore.getState().refresh();
});

function expectIdle(status: string) {
  expect(syncStore.getState()).toMatchObject({ status, inProgress: false });
}

describe("setUpNewUser", () => {
  it("returns the key code and moves to healthy", async () => {
    vi.mocked(setupSync).mockImplementation(async () => {
      expect(syncStore.getState().inProgress).toBe(true);
      writeCredentials(credentials);
      return "KEY";
    });
    expect(await setUpNewUser()).toBe("KEY");
    expect(setupSync).toHaveBeenCalledWith(expect.any(String), undefined);
    expect(syncStore.getState().userId).toBe("u1");
    expectIdle("healthy");
  });

  it("returns null when an invite is needed, then sends the trimmed code", async () => {
    vi.mocked(setupSync)
      .mockRejectedValueOnce(new ApiError("invite_required"))
      .mockResolvedValueOnce("KEY");
    expect(await setUpNewUser()).toBeNull();
    expectIdle("unregistered");

    await setUpNewUser(" ABCD-EFGH ");
    expect(setupSync).toHaveBeenLastCalledWith(expect.any(String), "ABCD-EFGH");
  });

  it("passes other failures on and stays unregistered", async () => {
    vi.mocked(setupSync).mockRejectedValueOnce(new ApiError("invite_invalid"));
    await expect(setUpNewUser("NOPE")).rejects.toMatchObject({
      code: "invite_invalid",
    });
    expectIdle("unregistered");
  });

  it("never replaces credentials another tab stored", async () => {
    writeCredentials(credentials);
    await expect(setUpNewUser()).rejects.toThrow("already set up");
    expect(setupSync).not.toHaveBeenCalled();
    expectIdle("healthy");
  });

  it("runs once when pressed twice", async () => {
    let finish!: (key: string) => void;
    vi.mocked(setupSync).mockReturnValueOnce(
      new Promise((resolve) => (finish = resolve)),
    );
    const first = setUpNewUser();
    await expect(setUpNewUser()).rejects.toThrow("already running");
    expect(syncStore.getState().inProgress).toBe(true);
    finish("KEY");
    await first;
    expect(setupSync).toHaveBeenCalledTimes(1);
  });
});

describe("joinExistingUser", () => {
  it("runs the first sync after joining", async () => {
    vi.mocked(syncNow).mockImplementation(async () => {
      expect(syncStore.getState().inProgress).toBe(false);
      return true;
    });
    expect(await joinExistingUser("u1", "KEY")).toBe(true);
    expect(syncNow).toHaveBeenCalledTimes(1);
  });

  it("stays joined when the first sync fails", async () => {
    vi.mocked(joinSync).mockImplementation(async () =>
      writeCredentials(credentials),
    );
    vi.mocked(syncNow).mockRejectedValueOnce(new NetworkError());
    await expect(joinExistingUser("u1", "KEY")).rejects.toThrow();
    expectIdle("healthy");
  });

  it("calls onJoined after joining and before the first sync, never on refusal", async () => {
    const onJoined = vi.fn(() => expect(syncNow).not.toHaveBeenCalled());
    vi.mocked(joinSync).mockRejectedValueOnce(new NetworkError());
    await expect(joinExistingUser("u1", "KEY", onJoined)).rejects.toThrow();
    expect(onJoined).not.toHaveBeenCalled();

    await joinExistingUser("u1", "KEY", onJoined);
    expect(onJoined).toHaveBeenCalledOnce();
    expect(syncNow).toHaveBeenCalledOnce();
  });

  it("joins with a trimmed user id and moves to healthy", async () => {
    vi.mocked(joinSync).mockImplementation(async () =>
      writeCredentials(credentials),
    );
    await joinExistingUser(" u1\n", "KEY");
    expect(joinSync).toHaveBeenCalledWith("u1", "KEY", expect.any(String));
    expectIdle("healthy");
  });

  it("joins again from expired", async () => {
    writeCredentials({ ...credentials, lastSyncedAt: "2020-01-01T00:00:00Z" });
    syncStore.getState().refresh();
    expectIdle("expired");
    vi.mocked(joinSync).mockImplementation(async () =>
      writeCredentials(credentials),
    );
    await joinExistingUser("u1", "KEY");
    expectIdle("healthy");
  });

  it("stays expired when joining again fails", async () => {
    writeCredentials({
      ...credentials,
      lastSyncedAt: new Date().toISOString(),
    });
    syncStore.getState().markExpired();
    vi.mocked(joinSync).mockRejectedValueOnce(new NetworkError());
    await expect(joinExistingUser("u1", "KEY")).rejects.toThrow();
    expectIdle("expired");
  });

  it("reports a malformed user id like an unknown one", async () => {
    vi.mocked(joinSync).mockRejectedValueOnce(new ApiError("invalid_request"));
    await expect(joinExistingUser("nope", "KEY")).rejects.toMatchObject({
      code: "registration_rejected",
    });
    expect(syncNow).not.toHaveBeenCalled();
    expectIdle("unregistered");
  });

  it("passes other failures on", async () => {
    vi.mocked(joinSync).mockRejectedValueOnce(new NetworkError());
    await expect(joinExistingUser("u1", "KEY")).rejects.toBeInstanceOf(
      NetworkError,
    );
    expectIdle("unregistered");
  });
});
