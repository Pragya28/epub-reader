// @vitest-environment node
// Every path in the client UX flow, through the real actions, store, engine and
// encryption, against a fake server. jsdom's typed arrays fail Web Crypto's
// checks, hence node. The library is stood in for here; sync-merge.test.ts
// covers the engine with the real merge.
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyBackup,
  readBackup,
} from "@/features/library/actions/import-backup";
import { loadLibrary } from "@/features/library/actions/load-library";
import {
  encryptArchive,
  generateKey,
} from "@/services/backup/backup-encryption";
import { BackupFormatError } from "@/services/backup/backup-types";
import { decodeKey } from "@/services/backup/encryption-key-code";
import {
  readCredentials,
  writeCredentials,
} from "@/services/sync/sync-credentials";

import { joinExistingUser, setUpNewUser } from "../actions/join-sync";
import { answerConflicts, resync, syncNow } from "../actions/run-sync";
import { syncStore } from "../store/sync-store";
import { failureMessage } from "../utils/failure-message";

// The store reads localStorage as soon as it is imported.
const items = vi.hoisted(() => {
  const map = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  } as Storage;
  return map;
});

vi.mock("@/features/library/actions/export-library", () => ({
  exportLibrary: async () => new Blob(["library"]),
}));
vi.mock("@/features/library/actions/import-backup", () => ({
  readBackup: vi.fn(),
  applyBackup: vi.fn(),
}));
vi.mock("@/features/library/actions/load-library", () => ({
  loadLibrary: vi.fn(),
}));

const SYNCED = "2026-12-21T00:00:00.000Z";
const USER = "7f0c0a52-6f0e-4d3e-9a55-0a4f6f1f2b11";

let remote: Uint8Array<ArrayBuffer> | null;
// Endpoint or transfer -> an error code, or "drop" for a lost connection.
let failures: Record<string, string>;
let calls: string[];

async function fakeServer(input: RequestInfo | URL, init?: RequestInit) {
  const body =
    typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  const name = String(input).replace("/api/", "") + (body?.step ?? "");
  calls.push(name);
  const failure = failures[name];
  if (failure === "drop") throw new TypeError("Failed to fetch");
  if (failure) {
    return Response.json({ error: { code: failure } }, { status: 400 });
  }
  switch (name) {
    case "setup":
      return Response.json({ userId: USER, token: "t1" });
    case "register":
    case "recover":
      return Response.json({ token: "t2" });
    case "pull":
      return Response.json({
        lastSyncedAt: remote && SYNCED,
        downloadUrl: remote ? "blob:get" : undefined,
      });
    case "blob:get":
      return new Response(remote);
    case "pushrequest":
      return Response.json({ uploadUrl: "blob:put" });
    case "blob:put":
      remote = init!.body as Uint8Array<ArrayBuffer>;
      return new Response(null, { headers: { ETag: '"e"' } });
    default:
      return Response.json({
        lastSyncedAt: new Date().toISOString(),
        deviceCount: 1,
      });
  }
}

const PUSH = ["pushrequest", "blob:put", "pushconfirm"];
const conflict = {
  localId: "b1",
  title: "Emma",
  localChapter: 1,
  localTotal: 9,
  backupChapter: 4,
  backupTotal: 9,
};
const summary = { restored: 1, skipped: 0, conflictsResolved: 0, failed: 0 };

const messageOf = async (action: Promise<unknown>) =>
  failureMessage(
    await action.then(
      () => expect.fail("should have failed"),
      (error: unknown) => error,
    ),
  );

// Set up, synced once, with the calls so far forgotten.
async function syncedDevice() {
  await setUpNewUser();
  await syncNow();
  calls = [];
}

beforeEach(() => {
  vi.clearAllMocks();
  items.clear();
  remote = null;
  failures = {};
  calls = [];
  vi.stubGlobal("fetch", fakeServer);
  vi.mocked(readBackup).mockResolvedValue({ data: {} as never, conflicts: [] });
  vi.mocked(applyBackup).mockResolvedValue(summary);
  syncStore.setState({ inProgress: false, conflicts: null });
  syncStore.getState().refresh();
});

describe("sync flow", () => {
  it("sets up, asking for an invite, then uploads this library", async () => {
    failures.setup = "invite_required";
    expect(await setUpNewUser()).toBeNull();
    expect(syncStore.getState().status).toBe("unregistered");

    failures = {};
    expect(await setUpNewUser("ABCD")).toBe(readCredentials()?.keyCode);
    expect(syncStore.getState()).toMatchObject({
      status: "healthy",
      lastSyncedAt: null,
    });

    calls = [];
    expect(await syncNow()).toBe(true);
    expect(calls).toEqual(["pull", ...PUSH]);
    expect(applyBackup).not.toHaveBeenCalled();
    expect(syncStore.getState()).toMatchObject({
      status: "healthy",
      deviceCount: 1,
      lastSyncedAt: expect.any(String),
    });
  });

  it("joins, then merges the synced copy and uploads the result", async () => {
    await syncedDevice();
    const { keyCode } = readCredentials()!;
    items.clear();
    syncStore.getState().refresh();

    expect(await joinExistingUser(USER, keyCode)).toBe(true);
    expect(calls).toEqual(["register", "pull", "blob:get", ...PUSH]);
    expect(applyBackup).toHaveBeenCalledTimes(1);
    expect(loadLibrary).toHaveBeenCalled();
    expect(syncStore.getState().status).toBe("healthy");
  });

  it("explains a refused join and a mistyped key", async () => {
    await syncedDevice();
    const { keyCode } = readCredentials()!;
    items.clear();
    syncStore.getState().refresh();

    failures.register = "registration_rejected";
    expect(await messageOf(joinExistingUser(USER, keyCode))).toMatch(
      /user ID or encryption key is wrong/,
    );
    calls = [];
    expect(await messageOf(joinExistingUser(USER, "ABCD"))).toMatch(
      /valid key/,
    );
    expect(calls).toEqual([]);
    expect(syncStore.getState().status).toBe("unregistered");
  });

  it("asks about a conflict before uploading", async () => {
    await syncedDevice();
    vi.mocked(readBackup).mockResolvedValue({
      data: {} as never,
      conflicts: [conflict],
    });
    const sync = syncNow();
    await vi.waitFor(() =>
      expect(syncStore.getState().conflicts).toEqual([conflict]),
    );
    expect(calls).toEqual(["pull", "blob:get"]);

    const choices = new Map([["b1", "keep" as const]]);
    answerConflicts(choices);
    expect(await sync).toBe(true);
    expect(applyBackup).toHaveBeenCalledWith(expect.anything(), choices);
    expect(calls).toEqual(["pull", "blob:get", ...PUSH]);
  });

  it("uploads nothing when a conflict is cancelled", async () => {
    await syncedDevice();
    const before = syncStore.getState().lastSyncedAt;
    vi.mocked(readBackup).mockResolvedValue({
      data: {} as never,
      conflicts: [conflict],
    });
    const sync = syncNow();
    await vi.waitFor(() =>
      expect(syncStore.getState().conflicts).not.toBeNull(),
    );
    answerConflicts(null);
    expect(await sync).toBe(false);
    expect(calls).toEqual(["pull", "blob:get"]);
    expect(syncStore.getState().lastSyncedAt).toBe(before);
  });

  it.each(["pull", "blob:get", "pushrequest", "blob:put", "pushconfirm"])(
    "keeps the last synced time when the connection drops at %s",
    async (step) => {
      await syncedDevice();
      const before = syncStore.getState().lastSyncedAt;
      failures[step] = "drop";
      expect(await messageOf(syncNow())).toMatch(/connection dropped/);
      expect(syncStore.getState()).toMatchObject({
        status: "healthy",
        lastSyncedAt: before,
        inProgress: false,
      });

      failures = {};
      expect(await syncNow()).toBe(true);
    },
  );

  it("moves to expired without an error, then recovers", async () => {
    await syncedDevice();
    failures.pull = "token_expired";
    expect(await messageOf(syncNow())).toBeNull();
    expect(syncStore.getState().status).toBe("expired");

    failures = {};
    calls = [];
    expect(await resync()).toBe(true);
    expect(calls).toEqual(["recover", "pull", "blob:get", ...PUSH]);
    expect(syncStore.getState().status).toBe("healthy");
  });

  it("joins again when the server no longer knows the device", async () => {
    await syncedDevice();
    const { userId, keyCode } = readCredentials()!;
    syncStore.getState().markExpired();
    failures.recover = "invalid_credentials";
    expect(await messageOf(resync())).toMatch(/join sync again/);
    expect(syncStore.getState()).toMatchObject({ status: "expired", userId });

    expect(await joinExistingUser(userId, keyCode)).toBe(true);
    expect(syncStore.getState().status).toBe("healthy");
  });

  it("never uploads over a copy it can't read", async () => {
    await syncedDevice();
    const foreign = await encryptArchive(new Uint8Array(4), generateKey());
    remote = foreign;
    expect(await messageOf(syncNow())).toMatch(/doesn't match/);

    await setRemoteReadable();
    vi.mocked(readBackup).mockRejectedValueOnce(new BackupFormatError("new"));
    expect(await messageOf(syncNow())).toMatch(/Update the app/);

    vi.mocked(applyBackup).mockResolvedValueOnce({ ...summary, failed: 2 });
    expect(await messageOf(syncNow())).toMatch(/restore 2 books/);
    expect(calls).not.toContain("pushrequest");
  });

  it("shows the same state after a reload", async () => {
    await syncedDevice();
    const { status, userId, lastSyncedAt, deviceCount } = syncStore.getState();

    const reload = async () => {
      vi.resetModules();
      return (await import("../store/sync-store")).syncStore.getState();
    };
    expect(await reload()).toMatchObject({
      status,
      userId,
      lastSyncedAt,
      deviceCount,
      inProgress: false,
    });

    writeCredentials({
      ...readCredentials()!,
      lastSyncedAt: "2020-01-01T00:00:00.000Z",
    });
    expect((await reload()).status).toBe("expired");
  });
});

// Puts back an archive this device's own key opens.
async function setRemoteReadable() {
  remote = await encryptArchive(
    new Uint8Array(4),
    await decodeKey(readCredentials()!.keyCode),
  );
}
