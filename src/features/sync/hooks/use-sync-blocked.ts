import {
  backupStore,
  isBackupRunning,
} from "@/features/library/store/backup-store";

import { syncStore } from "../store/sync-store";

// True while a sync, export or import runs. A sync can't start then, because
// each of them reads or rewrites the whole library.
export function useSyncBlocked(): boolean {
  const syncing = syncStore((s) => s.inProgress);
  const backupRunning = backupStore(isBackupRunning);
  return syncing || backupRunning;
}
