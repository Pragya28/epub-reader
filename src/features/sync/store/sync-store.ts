import { create } from "zustand";
import { devtools } from "zustand/middleware";

import type { ProgressConflict } from "@/features/library/actions/import-backup";
import {
  readCredentials,
  type SyncCredentials,
} from "@/services/sync/sync-credentials";

// Mirrors contracts/auth-constants.ts; src/ takes only types from contracts/.
const DEVICE_IDLE_EXPIRY_MS: typeof import("@contracts/auth-constants").DEVICE_IDLE_EXPIRY_MS =
  7 * 24 * 60 * 60 * 1000;

export type SyncStatus = "unregistered" | "healthy" | "expired";

interface SyncStore {
  status: SyncStatus;
  userId: string | null;
  lastSyncedAt: string | null;
  deviceCount: number | null;
  inProgress: boolean;
  // Waiting for the user's answer mid-sync; null when nothing is pending.
  conflicts: ProgressConflict[] | null;
  refresh: (now?: number) => void;
  markExpired: () => void;
  setInProgress: (value: boolean) => void;
  setConflicts: (value: ProgressConflict[] | null) => void;
}

// A week since the last sync means the token has idled out, which survives a
// reload. It can be early, since any call bumps the server's idle clock, and
// that is harmless: recovering a token that still works just syncs.
export function statusOf(
  credentials: SyncCredentials | null,
  now: number,
): SyncStatus {
  if (!credentials) return "unregistered";
  const { lastSyncedAt } = credentials;
  return lastSyncedAt && now - Date.parse(lastSyncedAt) >= DEVICE_IDLE_EXPIRY_MS
    ? "expired"
    : "healthy";
}

function fromStorage(now = Date.now()) {
  const credentials = readCredentials();
  return {
    status: statusOf(credentials, now),
    userId: credentials?.userId ?? null,
    lastSyncedAt: credentials?.lastSyncedAt ?? null,
    deviceCount: credentials?.deviceCount ?? null,
  };
}

export const syncStore = create<SyncStore>()(
  devtools(
    (set) => ({
      ...fromStorage(),
      inProgress: false,
      conflicts: null,

      refresh: (now) => set(fromStorage(now), false, "sync/refresh"),

      markExpired: () => set({ status: "expired" }, false, "sync/markExpired"),

      setInProgress: (value) =>
        set({ inProgress: value }, false, "sync/setInProgress"),

      setConflicts: (value) =>
        set({ conflicts: value }, false, "sync/setConflicts"),
    }),
    { name: "sync-store" },
  ),
);
