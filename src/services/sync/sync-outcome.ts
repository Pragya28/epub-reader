// One value per way a sync can fail, so the UI can switch on it.
import {
  DecryptionError,
  WrongKeyError,
} from "@/services/backup/backup-encryption";
import { BackupFormatError } from "@/services/backup/backup-types";

import { ApiError, NetworkError, PartialMergeError } from "./sync-errors";

export type SyncFailure =
  | "network"
  | "expired"
  | "rejoin"
  | "key_mismatch"
  | "unreadable"
  | "partial_merge"
  | "server";

// Null for anything that isn't a sync failure: an ApiError about joining (read
// its `code`) or a local fault, which the caller shouldn't report as either.
export function syncFailureOf(error: unknown): SyncFailure | null {
  if (error instanceof NetworkError) return "network";
  if (error instanceof PartialMergeError) return "partial_merge";
  // Before DecryptionError, which it extends.
  if (error instanceof WrongKeyError) return "key_mismatch";
  if (error instanceof DecryptionError || error instanceof BackupFormatError) {
    return "unreadable";
  }
  if (!(error instanceof ApiError)) return null;
  switch (error.code) {
    case "token_expired":
      return "expired";
    case "invalid_credentials":
    case "device_removed":
      return "rejoin";
    case "server_error":
    case "invalid_request":
      return "server";
    default:
      return null;
  }
}
