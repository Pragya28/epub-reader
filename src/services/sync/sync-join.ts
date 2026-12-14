// The two ways a device starts syncing: as a new user, or by joining one.
import { generateKey } from "@/services/backup/backup-encryption";
import { decodeKey, encodeKey } from "@/services/backup/encryption-key-code";
import { deriveRegistrationProof } from "@/services/backup/registration-proof";

import { register, setup } from "./sync-api";
import { regenerateDeviceId, writeCredentials } from "./sync-credentials";
import { ApiError } from "./sync-errors";

// A device id the server already knows is replaced, and the call made once more.
async function withFreshDeviceId<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "device_exists")) {
      throw error;
    }
    regenerateDeviceId();
    return call();
  }
}

// Creates a new user with a new encryption key. Returns the key as a typed
// code, which the user must save: the server never has it.
export async function setupSync(
  label: string,
  inviteCode?: string,
): Promise<string> {
  const key = generateKey();
  const keyCode = await encodeKey(key);
  const proof = await deriveRegistrationProof(key);
  const { userId, token } = await withFreshDeviceId(() =>
    setup({ label, proof, inviteCode }),
  );
  writeCredentials({ userId, keyCode, token, lastSyncedAt: null });
  return keyCode;
}

// Adds this device to an existing user. A mistyped key raises KeyCodeError
// before anything is sent.
export async function joinSync(
  userId: string,
  keyCode: string,
  label: string,
): Promise<void> {
  const key = await decodeKey(keyCode);
  const proof = await deriveRegistrationProof(key);
  const { token } = await withFreshDeviceId(() =>
    register({ userId, label, proof }),
  );
  writeCredentials({
    userId,
    keyCode: await encodeKey(key),
    token,
    lastSyncedAt: null,
  });
}
