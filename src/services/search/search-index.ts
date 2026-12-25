import { db } from "@/services/storage/db";
import type { StoredSearchIndexEntry } from "@/services/storage/storage-types";

// Rows per transaction. The browser works through a book's rows in order, and
// everything else waits: a long book written at once held up saving the reading
// position for seconds.
const BATCH_SIZE = 1000;

// Marks an index that is still being written. No real word is empty. It is
// added before the book's words, so it is the book's first row while it exists.
const UNFINISHED = "";

/** Whether a book has a finished index. One cut short by a closed tab doesn't
 * count, so it gets built again. */
export async function hasIndex(bookId: string): Promise<boolean> {
  const first = await db.searchIndex.where({ bookId }).first();
  return first !== undefined && first.word !== UNFINISHED;
}

/**
 * Replaces one book's index, in batches. Clearing the old rows first matters:
 * nothing else keeps a second build from doubling them.
 *
 * The marker also stops a build that is no longer wanted. A newer build of the
 * same book, or deleting the book, removes it together with the other rows.
 */
export async function putIndexEntries(
  entries: StoredSearchIndexEntry[],
): Promise<void> {
  if (entries.length === 0) return;
  const { bookId } = entries[0];

  const marker = await db.transaction("rw", db.searchIndex, async () => {
    await db.searchIndex.where({ bookId }).delete();
    return db.searchIndex.add({ word: UNFINISHED, bookId, chapter: -1 });
  });

  for (let start = 0; start < entries.length; start += BATCH_SIZE) {
    const wanted = await db.transaction("rw", db.searchIndex, async () => {
      if (!(await db.searchIndex.get(marker))) return false;
      await db.searchIndex.bulkAdd(entries.slice(start, start + BATCH_SIZE));
      return true;
    });
    if (!wanted) return;
  }

  await db.searchIndex.delete(marker);
}

export async function deleteIndex(bookId: string): Promise<void> {
  await db.searchIndex.where({ bookId }).delete();
}

export async function findMatches(
  word: string,
  bookId?: string,
): Promise<StoredSearchIndexEntry[]> {
  const matches = await db.searchIndex.where({ word }).toArray();
  return bookId ? matches.filter((entry) => entry.bookId === bookId) : matches;
}
