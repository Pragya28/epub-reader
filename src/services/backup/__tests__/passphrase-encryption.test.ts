import { describe, expect, it } from "vitest";
import { DecryptionError, WrongKeyError } from "../backup-encryption";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  isPassphraseEncrypted,
} from "../passphrase-encryption";

const DATA = new Uint8Array([1, 2, 3, 4]);

describe("passphrase encryption", () => {
  it("round-trips with the same passphrase", async () => {
    const file = await encryptWithPassphrase(DATA, "correct horse");
    expect(await decryptWithPassphrase(file, "correct horse")).toEqual(DATA);
  });

  it("reports a wrong passphrase as a wrong key", async () => {
    const file = await encryptWithPassphrase(DATA, "correct horse");
    await expect(
      decryptWithPassphrase(file, "wrong horse"),
    ).rejects.toBeInstanceOf(WrongKeyError);
  });

  it("accepts the same accented passphrase in either Unicode form", async () => {
    const file = await encryptWithPassphrase(DATA, "caf\u00e9");
    expect(await decryptWithPassphrase(file, "cafe\u0301")).toEqual(DATA);
  });

  it("uses a new salt for each file", async () => {
    const salt = async () =>
      (await encryptWithPassphrase(DATA, "same")).slice(8, 24);
    expect(await salt()).not.toEqual(await salt());
  });

  it("recognises only files that carry the marker", async () => {
    const file = await encryptWithPassphrase(DATA, "x");
    expect(isPassphraseEncrypted(file)).toBe(true);
    const zip = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0, 0, 0]);
    expect(isPassphraseEncrypted(zip)).toBe(false);
    expect(isPassphraseEncrypted(file.slice(0, 4))).toBe(false);
    expect(isPassphraseEncrypted(new Uint8Array())).toBe(false);
  });

  it("reports unmarked, truncated and unknown-version files as non-key errors", async () => {
    const file = await encryptWithPassphrase(DATA, "x");
    const unknownVersion = file.slice();
    unknownVersion[7] = 99;
    for (const bad of [
      DATA,
      file.slice(0, 12),
      file.slice(0, 30),
      unknownVersion,
    ]) {
      const result = decryptWithPassphrase(bad, "x");
      await expect(result).rejects.toBeInstanceOf(DecryptionError);
      await expect(result).rejects.not.toBeInstanceOf(WrongKeyError);
    }
  });
});
