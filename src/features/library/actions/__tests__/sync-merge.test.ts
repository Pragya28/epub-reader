// The sync engine driving the real export, read and merge code against a fake
// server.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createArchive, readArchive } from "@/services/backup/backup-archive";
import {
  getAllBooks,
  updateBookProgress,
} from "@/services/storage/book-repository";
import { writeCredentials } from "@/services/sync/sync-credentials";
import { PartialMergeError } from "@/services/sync/sync-errors";
import { startSync } from "@/services/sync/sync-run";
import { createFakeOpfsDirectory, stubOpfs } from "@/tests/utils/fake-opfs";
import { loadFixture } from "@/tests/utils/load-fixtures";
import { resetTestDb } from "@/tests/utils/reset-test-db";
import { exportLibrary } from "../export-library";
import {
  applyBackup,
  readBackup,
  type ConflictResolution,
} from "../import-backup";
import { importBook } from "../import-book";
import { resetLibrary } from "../reset-library";

vi.mock("@/services/search/search-service", () => ({
  buildIndex: vi.fn().mockResolvedValue(undefined),
}));

/* jsdom's typed arrays fail Web Crypto's checks, so the key and cipher are
   passed through here. sync-run.test.ts covers them for real. */
vi.mock("@/services/backup/backup-encryption", () => ({
  encryptArchive: async (bytes: Uint8Array) => bytes,
  decryptArchive: async (bytes: Uint8Array) => bytes,
}));
vi.mock("@/services/backup/encryption-key-code", () => ({
  decodeKey: async () => new Uint8Array(32),
}));

/* fake-indexeddb doesn't preserve Blobs, so the stored cover can't be zipped. */
vi.mock("@/services/storage/book-repository", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/storage/book-repository")
  >()),
  getBookCover: vi.fn().mockResolvedValue(undefined),
}));

const library = { exportLibrary, readBackup, applyBackup };

let remote: BodyInit | undefined;
let pushedWith: string | undefined;
let rotatedToken: string | undefined;

async function fakeServer(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  if (url === "blob:put") {
    remote = init!.body as BodyInit;
    return new Response(null, { headers: { ETag: '"e"' } });
  }
  if (url === "blob:get") return new Response(remote);
  if (url === "/api/pull") {
    return Response.json({
      lastSyncedAt: remote ? "2026-12-14T00:00:00.000Z" : null,
      downloadUrl: remote ? "blob:get" : undefined,
      token: rotatedToken,
    });
  }
  pushedWith = (init!.headers as Record<string, string>).Authorization;
  return JSON.parse(init!.body as string).step === "request"
    ? Response.json({ uploadUrl: "blob:put" })
    : Response.json({
        lastSyncedAt: "2026-12-14T01:00:00.000Z",
        deviceCount: 2,
      });
}

const sync = async (resolution?: ConflictResolution) => {
  const pending = await startSync(library);
  await pending.finish(
    new Map(
      resolution ? pending.conflicts.map((c) => [c.localId, resolution]) : [],
    ),
  );
  return pending.conflicts;
};

const remoteArchive = () => readArchive(new Blob([remote as BlobPart]));

async function readTo(chapterIndex: number) {
  const [book] = await getAllBooks();
  await updateBookProgress(book.id, {
    chapterIndex,
    totalChapters: 5,
    scrollFraction: 0,
    atDocumentEnd: false,
    percent: chapterIndex / 5,
    updatedAt: Date.now(),
  });
}

// Leaves the server holding a book at chapter 3 and this device at chapter 1.
async function diverge() {
  await importBook(await loadFixture("valid-book.epub"));
  await readTo(3);
  await sync();
  await readTo(1);
}

beforeEach(async () => {
  await resetTestDb();
  stubOpfs(createFakeOpfsDirectory());
  localStorage.clear();
  writeCredentials({
    userId: "user",
    keyCode: "key",
    token: "old",
    lastSyncedAt: null,
  });
  remote = pushedWith = rotatedToken = undefined;
  vi.stubGlobal("fetch", fakeServer);
});

afterEach(() => {
  stubOpfs(undefined);
  vi.unstubAllGlobals();
});

describe("sync with the real merge logic", () => {
  it("pushes this library when nothing has been pushed yet", async () => {
    await importBook(await loadFixture("valid-book.epub"));
    await sync();
    expect((await remoteArchive()).manifest.books).toHaveLength(1);
  });

  it("restores the remote books onto an empty device", async () => {
    await importBook(await loadFixture("valid-book.epub"));
    await sync();
    await resetLibrary();

    await sync();
    expect(await getAllBooks()).toHaveLength(1);
    expect((await remoteArchive()).files.size).toBe(1);
  });

  it.each([
    ["keep", 1],
    ["take-backup", 3],
  ] as const)(
    "reports a conflict and honours %s",
    async (resolution, chapter) => {
      await diverge();

      expect(await sync(resolution)).toEqual([
        expect.objectContaining({ localChapter: 1, backupChapter: 3 }),
      ]);
      const [local] = await getAllBooks();
      expect(local.progress?.chapterIndex).toBe(chapter);
      const [pushed] = (await remoteArchive()).manifest.books;
      expect(pushed.progress?.chapterIndex).toBe(chapter);
    },
  );

  it("pushes with the token that pull rotated", async () => {
    rotatedToken = "new";
    await sync();
    expect(pushedWith).toBe("Bearer new");
  });

  it("leaves the remote copy alone after a partial merge", async () => {
    await importBook(await loadFixture("valid-book.epub"));
    await sync();
    const archive = await remoteArchive();
    const blob = await createArchive({ ...archive, files: new Map() });
    const withoutFile = new Uint8Array(await blob.arrayBuffer());
    remote = withoutFile;
    await resetLibrary();

    await expect(sync()).rejects.toBeInstanceOf(PartialMergeError);
    expect(remote).toBe(withoutFile);
  });
});
