import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBookFile } from "@/services/storage/book-files";
import {
  getAllBooks,
  updateBookProgress,
} from "@/services/storage/book-repository";
import { listGroupings } from "@/services/storage/groupings";
import { createFakeOpfsDirectory, stubOpfs } from "@/tests/utils/fake-opfs";
import { loadFixture } from "@/tests/utils/load-fixtures";
import { resetTestDb } from "@/tests/utils/reset-test-db";
import {
  addBookToCollection,
  createCollection,
} from "../../actions/collections";
import { importBook } from "../../actions/import-book";
import { resetLibrary } from "../../actions/reset-library";
import { backupStore } from "../../store/backup-store";
import { useBackup } from "../use-backup";

const downloadBlob = vi.hoisted(() => vi.fn());
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/utils/download-blob", () => ({ downloadBlob }));
vi.mock("@/components/toast/toast", () => ({ notify }));
vi.mock("@/services/search/search-service", () => ({
  buildIndex: vi.fn().mockResolvedValue(undefined),
}));
/* fake-indexeddb doesn't preserve Blob fidelity, and covers have no OPFS path
   to round-trip through. */
vi.mock("@/services/storage/book-repository", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/services/storage/book-repository")
  >()),
  getBookCover: vi.fn(async (bookId: string) => ({
    bookId,
    cover: new Blob(["cover-bytes"], { type: "image/jpeg" }),
  })),
}));

const NOT_A_BACKUP = "This file isn't a Librune backup.";
const PASSPHRASE = "correct horse";

beforeEach(async () => {
  await resetTestDb();
  stubOpfs(createFakeOpfsDirectory());
  localStorage.clear();
  vi.clearAllMocks();
  backupStore.setState(backupStore.getInitialState());
});

afterEach(() => stubOpfs(undefined));

/** Saves a one-book library at chapter 6, then empties it. */
async function backUpAndReset(passphrase?: string) {
  const { id } = await importBook(await loadFixture("valid-book.epub"));
  await updateBookProgress(id, {
    chapterIndex: 5,
    totalChapters: 10,
    scrollFraction: 0,
    anchorPath: null,
    atDocumentEnd: false,
    percent: 50,
    updatedAt: Date.now(),
  });
  await addBookToCollection(await createCollection("Favorites"), id);

  const { result } = renderHook(() => useBackup());
  await act(() => result.current.exportNow(passphrase));
  const [blob, name] = downloadBlob.mock.calls[0] as [Blob, string];
  await resetLibrary();
  expect(await getAllBooks()).toEqual([]);
  return { result, file: new File([blob], name) };
}

async function expectRestored() {
  const books = await getAllBooks();
  expect(books).toHaveLength(1);
  expect(books[0].progress?.chapterIndex).toBe(5);
  const original = await loadFixture("valid-book.epub");
  const stored = await getBookFile(books[0].id);
  expect(new Uint8Array(await stored!.file.arrayBuffer())).toEqual(
    new Uint8Array(await original.arrayBuffer()),
  );
  expect((await listGroupings("collection"))[0]?.name).toBe("Favorites");
}

describe("backup round trip", () => {
  it("restores the library from an encrypted backup", async () => {
    const { result, file } = await backUpAndReset(PASSPHRASE);
    await act(() => result.current.importFile(file));
    expect(await getAllBooks()).toEqual([]);

    await act(() => result.current.unlock(PASSPHRASE));

    await expectRestored();
    expect(result.current.importing).toBe(false);
  });

  it("restores the library from a plain backup without asking", async () => {
    const { result, file } = await backUpAndReset();
    await act(() => result.current.importFile(file));

    await expectRestored();
    expect(result.current.needsPassphrase).toBe(false);
  });

  it("treats a wrong passphrase differently from a file that isn't a backup", async () => {
    const { result, file } = await backUpAndReset(PASSPHRASE);
    await act(() => result.current.importFile(file));

    expect(await act(() => result.current.unlock("wrong"))).toBe(false);

    expect(result.current.needsPassphrase).toBe(true);
    expect(notify.error).not.toHaveBeenCalled();
    expect(await getAllBooks()).toEqual([]);
  });

  it("rejects an unrelated file and a cut-short plain backup", async () => {
    const { result, file } = await backUpAndReset();
    for (const bad of [
      new File(["just some text"], "notes.librune"),
      new File([file.slice(0, file.size / 2)], "half.zip"),
    ]) {
      notify.error.mockClear();
      await act(() => result.current.importFile(bad));
      expect(notify.error).toHaveBeenCalledExactlyOnceWith(NOT_A_BACKUP);
      expect(result.current.needsPassphrase).toBe(false);
      expect(result.current.importing).toBe(false);
    }
    expect(await getAllBooks()).toEqual([]);
  });

  it("restores nothing from a cut-short encrypted backup", async () => {
    const { result, file } = await backUpAndReset(PASSPHRASE);
    const half = new File([file.slice(0, file.size / 2)], "half.librune");
    await act(() => result.current.importFile(half));

    // Decryption can't tell missing data from a wrong passphrase.
    expect(await act(() => result.current.unlock(PASSPHRASE))).toBe(false);
    expect(await getAllBooks()).toEqual([]);
  });
});
