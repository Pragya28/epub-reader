// What this device needs to sync, kept in localStorage: no schema change, and
// resetting the library leaves sync set up. Writes are allowed to throw, since
// losing a rotated token silently would break sync later.
import { createId } from "@/utils/create-id";

const DEVICE_ID_KEY = "librune-sync-device-id";
const CREDENTIALS_KEY = "librune-sync-credentials";

export interface SyncCredentials {
  userId: string;
  keyCode: string;
  token: string;
  lastSyncedAt: string | null;
  // As of the last sync; absent before the first one.
  deviceCount?: number;
}

export function regenerateDeviceId(): string {
  const id = createId();
  localStorage.setItem(DEVICE_ID_KEY, id);
  return id;
}

export function getDeviceId(): string {
  return localStorage.getItem(DEVICE_ID_KEY) ?? regenerateDeviceId();
}

export function readCredentials(): SyncCredentials | null {
  const raw = localStorage.getItem(CREDENTIALS_KEY);
  return raw ? (JSON.parse(raw) as SyncCredentials) : null;
}

export function writeCredentials(credentials: SyncCredentials): void {
  localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(credentials));
}

// The device id stays: it identifies the device, not the account.
export function clearCredentials(): void {
  localStorage.removeItem(CREDENTIALS_KEY);
}
