import { describe, expect, it } from "vitest";

import { proofSchema } from "../../../../contracts/authenticated";
import { generateKey } from "../backup-encryption";
import { deriveRegistrationProof } from "../registration-proof";

const toHex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

describe("deriveRegistrationProof", () => {
  // Expected value computed with node:crypto hkdfSync. Changing the derivation
  // would lock every registered user out of adding devices.
  it("is HKDF-SHA256 of the key under the fixed label", async () => {
    expect(await deriveRegistrationProof(new Uint8Array(32).fill(7))).toBe(
      "412138e1dd88e3f82fb876d2d01d2ad7d557e11fc7836b8a4174a3792b008ffd",
    );
  });

  it("is a valid proof that differs per key and is never the key", async () => {
    const key = generateKey();
    const proof = await deriveRegistrationProof(key);
    expect(proofSchema.safeParse(proof).success).toBe(true);
    expect(proof).not.toBe(toHex(key));
    expect(await deriveRegistrationProof(generateKey())).not.toBe(proof);
  });
});
