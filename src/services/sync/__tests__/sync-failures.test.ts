// @vitest-environment node
// jsdom's typed arrays fail Web Crypto's checks.
// Every failure a sync can end in, as the caller sees it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encryptArchive } from "@/services/backup/backup-encryption";
import type { BackupData } from "@/services/backup/backup-types";
import { encodeKey } from "@/services/backup/encryption-key-code";

import { readCredentials, writeCredentials } from "../sync-credentials";
import { syncFailureOf } from "../sync-outcome";
import { startSync } from "../sync-run";

const key = new Uint8Array(32).fill(7);
const fetchMock = vi.fn<typeof fetch>();

const library = {
  exportLibrary: async () => new Blob(["local"]),
  readBackup: async () => ({ data: {} as BackupData, conflicts: [] }),
  applyBackup: vi.fn(async () => ({ failed: 0 })),
};

const ok = (body: object) => Response.json(body);
const refused = (code: string, status = 401) =>
  Response.json({ error: { code } }, { status });
const nothingYet = () => ok({ lastSyncedAt: null });
const hasRemote = () =>
  ok({ downloadUrl: "https://blob.test/get", lastSyncedAt: "x" });
const uploadUrl = () => ok({ uploadUrl: "https://blob.test/put" });
const sealed = async (withKey = key) =>
  new Response(
    await encryptArchive(new TextEncoder().encode("remote"), withKey),
  );
const dropped = () => Promise.reject(new TypeError("connection lost"));

type Step = Response | (() => Promise<Response>);

async function failureOf(steps: Step[]) {
  for (const step of steps) {
    if (step instanceof Response) fetchMock.mockResolvedValueOnce(step);
    else fetchMock.mockImplementationOnce(step);
  }
  const error = await startSync(library)
    .then((pending) => pending.finish(null))
    .catch((e: unknown) => e);
  return syncFailureOf(error);
}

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
    token: "token",
    lastSyncedAt: null,
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("each failure is reported as its own outcome", () => {
  it.each<[string, () => Promise<Step[]> | Step[]]>([
    ["network", () => [dropped]],
    ["expired", () => [refused("token_expired")]],
    ["rejoin", () => [refused("invalid_credentials")]],
    [
      "key_mismatch",
      async () => [hasRemote(), await sealed(new Uint8Array(32).fill(8))],
    ],
    ["unreadable", () => [hasRemote(), new Response(new Uint8Array(4))]],
    [
      "partial_merge",
      async () => {
        library.applyBackup.mockResolvedValueOnce({ failed: 1 });
        return [hasRemote(), await sealed()];
      },
    ],
    ["server", () => [refused("server_error", 500)]],
  ])("%s", async (outcome, steps) => {
    expect(await failureOf(await steps())).toBe(outcome);
    expect(readCredentials()?.lastSyncedAt).toBeNull();
  });
});

// The paths in "04 - Client UX & Flow" under what happens when things go wrong.
// A key mismatch is covered above.
describe("when things go wrong mid-sync", () => {
  it("treats nothing pushed yet as a normal first push", async () => {
    const outcome = await failureOf([
      nothingYet(),
      uploadUrl(),
      new Response(null, { headers: { ETag: '"e"' } }),
      ok({ lastSyncedAt: "2026-12-14T00:00:00.000Z", deviceCount: 1 }),
    ]);
    expect(outcome).toBeNull();
    expect(readCredentials()?.lastSyncedAt).not.toBeNull();
  });

  it("reports a dropped upload as a network failure", async () => {
    expect(await failureOf([nothingYet(), uploadUrl(), dropped])).toBe(
      "network",
    );
    expect(readCredentials()?.lastSyncedAt).toBeNull();
  });

  it("reports a token that expires after the pull as expired", async () => {
    expect(await failureOf([nothingYet(), refused("token_expired")])).toBe(
      "expired",
    );
    expect(readCredentials()?.lastSyncedAt).toBeNull();
  });
});
