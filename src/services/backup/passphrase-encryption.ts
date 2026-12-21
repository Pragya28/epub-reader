import {
  DecryptionError,
  KEY_BYTES,
  decryptArchive,
  encryptArchive,
} from "./backup-encryption";

// File: [marker: "LIBRUNE"][version: 1 byte][salt: 16 bytes][encryptArchive envelope].
const MARKER = new TextEncoder().encode("LIBRUNE");
const VERSION = 1;
const SALT_BYTES = 16;
const SALT_START = MARKER.length + 1;
const HEADER_BYTES = SALT_START + SALT_BYTES;

// Not stored in the file, so changing it needs a new VERSION.
const PBKDF2_ITERATIONS = 600_000;

async function deriveKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  // Keyboards differ in how they compose accented characters; NFC makes the
  // same passphrase produce the same key on every device.
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    material,
    KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export function isPassphraseEncrypted(file: Uint8Array<ArrayBuffer>): boolean {
  return MARKER.every((byte, i) => file[i] === byte);
}

export async function encryptWithPassphrase(
  data: Uint8Array<ArrayBuffer>,
  passphrase: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const envelope = await encryptArchive(
    data,
    await deriveKey(passphrase, salt),
  );
  const out = new Uint8Array(HEADER_BYTES + envelope.length);
  out.set(MARKER);
  out[MARKER.length] = VERSION;
  out.set(salt, SALT_START);
  out.set(envelope, HEADER_BYTES);
  return out;
}

export async function decryptWithPassphrase(
  file: Uint8Array<ArrayBuffer>,
  passphrase: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!isPassphraseEncrypted(file)) {
    throw new DecryptionError("Not a passphrase-encrypted backup.");
  }
  if (file[MARKER.length] !== VERSION) {
    throw new DecryptionError("Unsupported encrypted backup version.");
  }
  const key = await deriveKey(passphrase, file.slice(SALT_START, HEADER_BYTES));
  return decryptArchive(file.slice(HEADER_BYTES), key);
}
