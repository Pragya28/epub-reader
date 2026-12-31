import type { BlobStore } from "../blob/blob.js";

// In-memory stand-in for the provider. `upload` plays the client PUT-ing to a
// signed URL and `download` the GET; the URLs are fake but carry the key so tests
// can assert on it.
export function createMemoryBlobStore(): BlobStore & {
  upload(key: string, bytes?: Uint8Array<ArrayBuffer>): string;
  download(url: string): Uint8Array<ArrayBuffer>;
} {
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  const etags = new Map<string, string>();
  let uploads = 0;
  return {
    signPut: async (key) => `memory://put/${key}`,
    signGet: async (key) => `memory://get/${key}`,
    etag: async (key) => etags.get(key) ?? null,
    delete: async (key) => {
      objects.delete(key);
      etags.delete(key);
    },
    download: (url) => {
      const bytes = objects.get(url.replace("memory://get/", ""));
      if (!bytes) throw new Error(`nothing stored at ${url}`);
      return bytes;
    },
    upload: (key, bytes = new Uint8Array()) => {
      objects.set(key, bytes);
      const etag = `"${++uploads}"`;
      etags.set(key, etag);
      return etag;
    },
  };
}
