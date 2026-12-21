import { exportLibrary } from "@/features/library/actions/export-library";
import {
  applyBackup,
  readBackup,
  type ConflictResolution,
  type ProgressConflict,
} from "@/features/library/actions/import-backup";
import { loadLibrary } from "@/features/library/actions/load-library";
import { syncFailureOf } from "@/services/sync/sync-outcome";
import { recoverSync, startSync } from "@/services/sync/sync-run";

import { syncStore } from "../store/sync-store";
import { runExclusive } from "./run-exclusive";

type Resolutions = Map<string, ConflictResolution>;

const library = { exportLibrary, readBackup, applyBackup };

// Set while a sync waits for the user's answer.
let answer: ((resolutions: Resolutions | null) => void) | null = null;

function askAbout(conflicts: ProgressConflict[]): Promise<Resolutions | null> {
  syncStore.getState().setConflicts(conflicts);
  return new Promise((resolve) => {
    answer = resolve;
  });
}

// Continues the waiting sync with the user's choices; null cancels it.
export function answerConflicts(resolutions: Resolutions | null): void {
  syncStore.getState().setConflicts(null);
  answer?.(resolutions);
  answer = null;
}

// Resolves to false if the user cancelled, in which case nothing was merged or
// uploaded.
function run(start: typeof startSync | typeof recoverSync): Promise<boolean> {
  return runExclusive(async () => {
    try {
      const { conflicts, finish } = await start(library);
      const resolutions =
        conflicts.length > 0 ? await askAbout(conflicts) : new Map();
      if (!resolutions) return false;
      try {
        await finish(resolutions);
      } finally {
        // Books may have been merged even when the upload then failed.
        await loadLibrary();
      }
      return true;
    } catch (error) {
      if (syncFailureOf(error) === "expired") {
        syncStore.getState().markExpired();
      }
      throw error;
    }
  });
}

export function syncNow(): Promise<boolean> {
  return run(startSync);
}

// "Resync", for an expired device.
export function resync(): Promise<boolean> {
  return run(recoverSync);
}
