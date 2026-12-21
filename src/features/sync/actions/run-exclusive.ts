import { syncStore } from "../store/sync-store";

// Runs one sync operation at a time, with the in-progress flag set around it.
// The store re-reads the credentials only on success, so a failed attempt to
// recover doesn't clear an expired status.
export async function runExclusive<T>(operation: () => Promise<T>): Promise<T> {
  if (syncStore.getState().inProgress) {
    throw new Error("A sync operation is already running");
  }
  syncStore.getState().setInProgress(true);
  try {
    const result = await operation();
    syncStore.getState().refresh();
    return result;
  } finally {
    syncStore.getState().setInProgress(false);
  }
}
