import { readCredentials } from "@/services/sync/sync-credentials";
import { ApiError } from "@/services/sync/sync-errors";
import { joinSync, setupSync } from "@/services/sync/sync-join";

import { syncStore } from "../store/sync-store";
import { deviceLabel } from "./device-label";
import { runExclusive } from "./run-exclusive";
import { syncNow } from "./run-sync";

// Creates a new user. Returns the key code to show once, or null when the
// server wants an invite code first.
export function setUpNewUser(inviteCode?: string): Promise<string | null> {
  return runExclusive(async () => {
    // Another tab may have set sync up. Going on would replace its key, which
    // nothing can bring back.
    if (readCredentials()) {
      syncStore.getState().refresh();
      throw new Error("Sync is already set up");
    }
    try {
      return await setupSync(deviceLabel(), inviteCode?.trim() || undefined);
    } catch (error) {
      if (error instanceof ApiError && error.code === "invite_required") {
        return null;
      }
      throw error;
    }
  });
}

// Adds this device to an existing user, or adds it again once the server no
// longer recognises it. Then runs the first sync, and resolves as `syncNow`
// does. If only that sync fails, the device has still joined: `onJoined` runs
// between the two, so a caller can tell which one failed.
export async function joinExistingUser(
  userId: string,
  keyCode: string,
  onJoined?: () => void,
): Promise<boolean> {
  await runExclusive(async () => {
    try {
      await joinSync(userId.trim(), keyCode, deviceLabel());
    } catch (error) {
      // A user id that isn't a UUID is refused as malformed. To the user it is
      // the same mistake as an unknown one.
      if (error instanceof ApiError && error.code === "invalid_request") {
        throw new ApiError("registration_rejected", { cause: error });
      }
      throw error;
    }
  });
  onJoined?.();
  return syncNow();
}
