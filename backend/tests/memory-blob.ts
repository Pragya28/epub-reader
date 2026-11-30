import type { BlobStore } from "../blob/blob.js";

// In-memory stand-in for the provider. `upload` plays the client PUT-ing to a
// signed URL; the URLs are fake but carry the key so tests can assert on it.
export function createMemoryBlobStore(): BlobStore & {
  upload(key: string): string;
} {
  const etags = new Map<string, string>();
  let uploads = 0;
  return {
    signPut: async (key) => `memory://put/${key}`,
    signGet: async (key) => `memory://get/${key}`,
    etag: async (key) => etags.get(key) ?? null,
    upload: (key) => {
      const etag = `"${++uploads}"`;
      etags.set(key, etag);
      return etag;
    },
  };
}
