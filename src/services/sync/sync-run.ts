// One sync, in two halves so the user can answer conflicts in between: pull and
// read the remote copy, then merge it and push the result.
import {
  decryptArchive,
  encryptArchive,
} from "@/services/backup/backup-encryption";
import type { BackupData } from "@/services/backup/backup-types";
import { decodeKey } from "@/services/backup/encryption-key-code";

import {
  confirmPush,
  downloadArchive,
  pull,
  recover,
  requestPush,
  uploadArchive,
} from "./sync-api";
import { readCredentials, writeCredentials } from "./sync-credentials";
import { ApiError, PartialMergeError } from "./sync-errors";

// The restore code lives in features/, which this layer doesn't import, so the
// caller passes it in. `C` is its conflict type, `R` its resolutions.
export interface SyncLibrary<C, R> {
  exportLibrary(): Promise<Blob>;
  readBackup(file: Blob): Promise<{ data: BackupData; conflicts: C[] }>;
  applyBackup(data: BackupData, resolutions: R): Promise<{ failed: number }>;
}

export interface PendingSync<C, R> {
  conflicts: C[];
  finish(resolutions: R): Promise<void>;
}

export async function startSync<C, R>(
  library: SyncLibrary<C, R>,
): Promise<PendingSync<C, R>> {
  const credentials = readCredentials();
  if (!credentials) throw new Error("Sync is not set up on this device");
  const key = await decodeKey(credentials.keyCode);

  // No download URL means nothing has been pushed yet.
  const { downloadUrl } = await pull();
  const remote = downloadUrl
    ? await library.readBackup(
        new Blob([
          await decryptArchive(await downloadArchive(downloadUrl), key),
        ]),
      )
    : null;

  return {
    conflicts: remote?.conflicts ?? [],
    async finish(resolutions) {
      if (remote) {
        const { failed } = await library.applyBackup(remote.data, resolutions);
        // Pushing now would overwrite the remote copy without those books.
        if (failed > 0) throw new PartialMergeError(failed);
      }

      const archive = await library.exportLibrary();
      const encrypted = await encryptArchive(
        new Uint8Array(await archive.arrayBuffer()),
        key,
      );
      const { uploadUrl } = await requestPush();
      const etag = await uploadArchive(uploadUrl, encrypted);
      const { lastSyncedAt, deviceCount } = await confirmPush(etag);
      // Read again: the calls above may have rotated the token.
      writeCredentials({
        ...readCredentials()!,
        lastSyncedAt,
        deviceCount,
      });
    },
  };
}

// For a device that idled out: gets a new token, then syncs as usual. A token
// that still works is fine too. `invalid_credentials` and `device_removed` are
// thrown on, and mean the device has to join again.
export async function recoverSync<C, R>(
  library: SyncLibrary<C, R>,
): Promise<PendingSync<C, R>> {
  try {
    await recover();
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "not_expired")) {
      throw error;
    }
  }
  return startSync(library);
}
