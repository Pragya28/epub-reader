import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/services/storage/db";
import { resetTestDb } from "@/tests/utils/reset-test-db";
import {
  deleteIndex,
  findMatches,
  hasIndex,
  putIndexEntries,
} from "../search-index";

const COUNT = 2500;
const wordsOf = (bookId: string, prefix = "word") =>
  Array.from({ length: COUNT }, (_, i) => ({
    word: `${prefix}${i}`,
    bookId,
    chapter: 0,
  }));
const rowsOf = (bookId: string) => db.searchIndex.where({ bookId }).count();

/** Waits until a build has written something but not everything. */
async function untilPartlyWritten(bookId: string) {
  while ((await rowsOf(bookId)) < 2) {
    await new Promise((resolve) => setTimeout(resolve));
  }
  expect(await rowsOf(bookId)).toBeLessThan(COUNT);
}

describe("putIndexEntries", () => {
  beforeEach(resetTestDb);

  it("stores every entry and nothing else", async () => {
    await putIndexEntries(wordsOf("a"));

    expect(await rowsOf("a")).toBe(COUNT);
    expect(await hasIndex("a")).toBe(true);
    expect(await findMatches(`word${COUNT - 1}`)).toHaveLength(1);
  });

  it("lets other database work through, and isn't an index until done", async () => {
    let done = false;
    const build = putIndexEntries(wordsOf("a")).then(() => (done = true));

    await untilPartlyWritten("a");
    await db.books.count();
    expect(done).toBe(false);
    expect(await hasIndex("a")).toBe(false);

    await build;
    expect(await hasIndex("a")).toBe(true);
  });

  it("replaces a build that is still running, without doubling rows", async () => {
    const first = putIndexEntries(wordsOf("a", "old"));
    await untilPartlyWritten("a");
    await Promise.all([first, putIndexEntries(wordsOf("a", "new"))]);

    expect(await rowsOf("a")).toBe(COUNT);
    expect(await findMatches("old0")).toHaveLength(0);
  });

  it("stops when the book is deleted meanwhile", async () => {
    const build = putIndexEntries(wordsOf("a"));
    await untilPartlyWritten("a");
    await deleteIndex("a");
    await build;

    expect(await rowsOf("a")).toBe(0);
  });
});
