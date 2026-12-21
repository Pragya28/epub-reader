import { KeyCodeError } from "@/services/backup/encryption-key-code";
import { ApiError, PartialMergeError } from "@/services/sync/sync-errors";
import { syncFailureOf } from "@/services/sync/sync-outcome";

const GENERIC = "Something went wrong with sync. Try again.";

// What to tell the user about a failed sync action. Null when the device has
// expired: the section switches to Resync, which says it already.
export function failureMessage(error: unknown): string | null {
  // Its own message says whether the key is mistyped or not a key at all.
  if (error instanceof KeyCodeError) return error.message;
  if (error instanceof ApiError) {
    if (error.code === "invite_invalid") return "That invite code isn't valid.";
    // Doesn't say which, so user ids can't be guessed.
    if (error.code === "registration_rejected") {
      return "The user ID or encryption key is wrong. Check both and try again.";
    }
  }
  if (error instanceof PartialMergeError) {
    const books = error.failed === 1 ? "1 book" : `${error.failed} books`;
    return `Couldn't restore ${books} from the synced copy, so nothing was uploaded.`;
  }

  switch (syncFailureOf(error)) {
    case "expired":
      return null;
    case "network":
      return "The connection dropped. Try again.";
    case "rejoin":
      return "This device needs to join sync again. Enter your user ID and encryption key.";
    case "key_mismatch":
      return "The encryption key on this device doesn't match your synced library. You need the key from another device that syncs.";
    case "unreadable":
      return "Couldn't read your synced library. Update the app and try again.";
    default:
      return GENERIC;
  }
}
