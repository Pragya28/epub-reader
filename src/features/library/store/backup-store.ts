import { create } from "zustand";
import { devtools } from "zustand/middleware";

import type { ProgressConflict } from "../actions/import-backup";

interface BackupStore {
  exporting: boolean;
  importing: boolean;
  // An encrypted backup is waiting for its passphrase.
  needsPassphrase: boolean;
  // Waiting for the user's answer mid-import; null when nothing is pending.
  conflicts: ProgressConflict[] | null;
}

// Kept outside the Settings screen, so leaving it mid-export or mid-import and
// coming back still shows the work as running.
export const backupStore = create<BackupStore>()(
  devtools(
    (): BackupStore => ({
      exporting: false,
      importing: false,
      needsPassphrase: false,
      conflicts: null,
    }),
    { name: "backup-store" },
  ),
);

export const isBackupRunning = (s: BackupStore) => s.exporting || s.importing;
