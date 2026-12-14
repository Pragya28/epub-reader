// @vitest-environment node
// jsdom's typed arrays fail Web Crypto's checks.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  decryptArchive,
  DecryptionError,
  encryptArchive,
  WrongKeyError,
} from "@/services/backup/backup-encryption";
import {
  BackupFormatError,
  type BackupData,
} from "@/services/backup/backup-types";
import { encodeKey } from "@/services/backup/encryption-key-code";

import { readCredentials, writeCredentials } from "../sync-credentials";
import { PartialMergeError } from "../sync-errors";
import { syncFailureOf } from "../sync-outcome";
import { recoverSync, startSync } from "../sync-run";

const key = new Uint8Array(32).fill(7);
const fetchMock = vi.fn<typeof fetch>();
const data = {} as BackupData;

const library = {
  exportLibrary: vi.fn(async () => new Blob(["local"])),
  readBackup: vi.fn(async (_: Blob) => ({ data, conflicts: ["conflict"] })),
  applyBackup: vi.fn(async (_: BackupData, __: string) => ({ failed: 0 })),
};

function respond(body: object) {
  fetchMock.mockResolvedValueOnce(Response.json(body));
}

function respondToPush() {
  respond({ uploadUrl: "https://blob.test/put" });
  fetchMock.mockResolvedValueOnce(
    new Response(null, { headers: { ETag: '"abc"' } }),
  );
  respond({ lastSyncedAt: "2026-12-14T00:00:00.000Z", deviceCount: 2 });
}

async function uploaded(call: number) {
  const body = fetchMock.mock.calls[call][1]!.body as Uint8Array<ArrayBuffer>;
  return new TextDecoder().decode(await decryptArchive(body, key));
}

describe("startSync", () => {
  beforeEach(async () => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
    vi.stubGlobal("fetch", fetchMock);
    writeCredentials({
      userId: "user",
      keyCode: await encodeKey(key),
      token: "token",
      lastSyncedAt: null,
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("goes straight to push when nothing has been pushed", async () => {
    respond({ lastSyncedAt: null });
    const pending = await startSync(library);
    expect(pending.conflicts).toEqual([]);

    respondToPush();
    await pending.finish("");
    expect(library.applyBackup).not.toHaveBeenCalled();
    expect(await uploaded(2)).toBe("local");
    expect(readCredentials()).toMatchObject({
      lastSyncedAt: "2026-12-14T00:00:00.000Z",
      deviceCount: 2,
    });
  });

  it("pauses on conflicts, then merges and pushes", async () => {
    respond({ downloadUrl: "https://blob.test/get", lastSyncedAt: "x" });
    fetchMock.mockResolvedValueOnce(
      new Response(
        await encryptArchive(new TextEncoder().encode("remote"), key),
      ),
    );
    const pending = await startSync(library);
    expect(pending.conflicts).toEqual(["conflict"]);
    expect(await library.readBackup.mock.calls[0][0].text()).toBe("remote");
    expect(library.applyBackup).not.toHaveBeenCalled();

    respondToPush();
    await pending.finish("keep");
    expect(library.applyBackup).toHaveBeenCalledWith(data, "keep");
    expect(await uploaded(3)).toBe("local");
  });

  it("does not push after a partial merge", async () => {
    respond({ downloadUrl: "https://blob.test/get", lastSyncedAt: "x" });
    fetchMock.mockResolvedValueOnce(
      new Response(
        await encryptArchive(new TextEncoder().encode("remote"), key),
      ),
    );
    library.applyBackup.mockResolvedValueOnce({ failed: 2 });
    const pending = await startSync(library);

    await expect(pending.finish("keep")).rejects.toBeInstanceOf(
      PartialMergeError,
    );
    expect(library.exportLibrary).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(readCredentials()?.lastSyncedAt).toBeNull();
  });

  // Each step before the confirm, failing in the order a sync runs them.
  const ok = (body: object) => Response.json(body);
  const down = () => new Response(null, { status: 503 });
  const uploadUrl = () => ok({ uploadUrl: "https://blob.test/put" });
  const uploadDone = () => new Response(null, { headers: { ETag: '"abc"' } });
  const hasRemote = () =>
    ok({ downloadUrl: "https://blob.test/get", lastSyncedAt: "x" });
  const nothingYet = () => ok({ lastSyncedAt: null });

  const attempt = async () => (await startSync(library)).finish("keep");

  it.each([
    ["pull", () => [down()]],
    ["download", () => [hasRemote(), down()]],
    ["upload request", () => [nothingYet(), down()]],
    ["upload", () => [nothingYet(), uploadUrl(), down()]],
    ["confirm", () => [nothingYet(), uploadUrl(), uploadDone(), down()]],
  ])(
    "keeps lastSyncedAt when the %s fails, and the next try works",
    async (_, responses) => {
      for (const res of responses()) fetchMock.mockResolvedValueOnce(res);
      await expect(attempt()).rejects.toThrow();
      expect(readCredentials()?.lastSyncedAt).toBeNull();

      respond({ lastSyncedAt: null });
      respondToPush();
      await attempt();
      expect(readCredentials()?.lastSyncedAt).not.toBeNull();
    },
  );

  const sealed = (withKey: Uint8Array<ArrayBuffer>) =>
    encryptArchive(new TextEncoder().encode("remote"), withKey);

  it.each([
    ["another key", () => sealed(new Uint8Array(32).fill(8)), WrongKeyError],
    ["a truncated file", async () => new Uint8Array(4), DecryptionError],
    ["a file that isn't a backup", () => sealed(key), BackupFormatError],
  ])("never pushes over %s", async (_, remote, expected) => {
    if (expected === BackupFormatError) {
      library.readBackup.mockRejectedValueOnce(new BackupFormatError("bad"));
    }
    fetchMock.mockResolvedValueOnce(hasRemote());
    fetchMock.mockResolvedValueOnce(new Response(await remote()));

    await expect(attempt()).rejects.toBeInstanceOf(expected);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(library.applyBackup).not.toHaveBeenCalled();
    expect(library.exportLibrary).not.toHaveBeenCalled();
    expect(readCredentials()?.lastSyncedAt).toBeNull();
  });
});

describe("recoverSync", () => {
  beforeEach(async () => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
    });
    vi.stubGlobal("fetch", fetchMock);
    writeCredentials({
      userId: "user",
      keyCode: await encodeKey(key),
      token: "old",
      lastSyncedAt: null,
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  const refuse = (code: string) =>
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { code } }, { status: 401 }),
    );
  const sentToken = () =>
    (fetchMock.mock.lastCall![1]!.headers as Record<string, string>)
      .Authorization;

  it("stores the new token and syncs with it", async () => {
    respond({ token: "new" });
    respond({ lastSyncedAt: null });
    await recoverSync(library);
    expect(readCredentials()?.token).toBe("new");
    expect(sentToken()).toBe("Bearer new");
  });

  it("syncs as usual when the device had not expired", async () => {
    refuse("not_expired");
    respond({ lastSyncedAt: null });
    await recoverSync(library);
    expect(sentToken()).toBe("Bearer old");
  });

  it("reports that the device has to join again", async () => {
    refuse("invalid_credentials");
    const error = await recoverSync(library).catch((e: unknown) => e);
    expect(syncFailureOf(error)).toBe("rejoin");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
