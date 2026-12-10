// Proof of key possession sent to `setup`/`register` (D7). One-way, so the
// encryption key never leaves the device.
const LABEL = "librune-register";

export async function deriveRegistrationProof(
  key: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const material = await crypto.subtle.importKey("raw", key, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(0),
      info: new TextEncoder().encode(LABEL),
    },
    material,
    256,
  );
  return [...new Uint8Array(bits)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
