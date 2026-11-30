import type { BlobStore } from "../blob/blob.js";

// In-memory stand-in for the provider. `upload` plays the client PUT-ing to a
// signed URL; the URLs are fake but carry the key so tests can assert on it.
export function createMemoryBlobStore(): BlobStore & {
  upload(key: string): void;
} {
  const objects = new Set<string>();
  return {
    signPut: async (key) => `memory://put/${key}`,
    signGet: async (key) => `memory://get/${key}`,
    exists: async (key) => objects.has(key),
    upload: (key) => void objects.add(key),
  };
}
