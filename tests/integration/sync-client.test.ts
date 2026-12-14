// @vitest-environment node
// Two devices running the client sync engine against the real handlers.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { BackupData } from "../../src/services/backup/backup-types";
import { readCredentials } from "../../src/services/sync/sync-credentials";
import { joinSync, setupSync } from "../../src/services/sync/sync-join";
import { startSync } from "../../src/services/sync/sync-run";
import { setBlobStore } from "../../backend/blob/blob";
import { createMemoryBlobStore } from "../../backend/tests/memory-blob";
import { createTestDb } from "../../backend/tests/test-db";
import { handlePull } from "../../backend/handlers/pull";
import { handlePush } from "../../backend/handlers/push";
import { handleRegister } from "../../backend/handlers/register";
import { handleSetup } from "../../backend/handlers/setup";

const handlers: Record<string, (req: Request) => Promise<Response>> = {
  "/api/setup": (req) => handleSetup(req),
  "/api/register": (req) => handleRegister(req),
  "/api/pull": (req) => handlePull(req),
  "/api/push": (req) => handlePush(req),
};

let pg: PGlite;
const store = createMemoryBlobStore();

async function route(url: string, init?: RequestInit): Promise<Response> {
  if (url.startsWith("memory://put/")) {
    const etag = store.upload(
      url.replace("memory://put/", ""),
      init!.body as Uint8Array<ArrayBuffer>,
    );
    return new Response(null, { headers: { ETag: etag } });
  }
  if (url.startsWith("memory://get/")) {
    return new Response(store.download(url));
  }
  return handlers[url](new Request(`http://x${url}`, init));
}

// A device is its own localStorage and its own library, here a list of titles.
function createDevice() {
  const items = new Map<string, string>();
  const books = new Set<string>();
  const storage = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => items.set(k, v),
    removeItem: (k: string) => items.delete(k),
  };
  const library = {
    exportLibrary: async () => new Blob([JSON.stringify([...books])]),
    readBackup: async (file: Blob) => ({
      data: JSON.parse(await file.text()) as BackupData,
      conflicts: [],
    }),
    applyBackup: async (data: BackupData) => {
      for (const title of data as unknown as string[]) books.add(title);
      return { failed: 0 };
    },
  };
  return {
    books,
    use: () => vi.stubGlobal("localStorage", storage),
    async sync() {
      this.use();
      await (await startSync(library)).finish(null);
    },
  };
}

beforeAll(async () => {
  pg = await createTestDb();
  setBlobStore(store);
  vi.stubGlobal("fetch", route);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await pg.close();
});

describe("sync client", () => {
  it("two devices end up with both libraries", async () => {
    const laptop = createDevice();
    const phone = createDevice();

    laptop.use();
    const keyCode = await setupSync("Laptop");
    const { userId } = readCredentials()!;
    laptop.books.add("Emma");
    await laptop.sync();

    phone.use();
    await joinSync(userId, keyCode, "Phone");
    phone.books.add("Dune");
    await phone.sync();
    expect([...phone.books].sort()).toEqual(["Dune", "Emma"]);
    expect(readCredentials()?.deviceCount).toBe(2);

    await laptop.sync();
    expect([...laptop.books].sort()).toEqual(["Dune", "Emma"]);
    expect(readCredentials()?.lastSyncedAt).not.toBeNull();
  });
});
