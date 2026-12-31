import { AwsClient } from "aws4fetch";

// The one file that imports the signer and reads the blob env vars. Everything
// else goes through these functions, so tests swap in a fake via `setBlobStore`
// and a provider move only touches this file.
export type BlobStore = {
  signPut(key: string, ttlSeconds: number): Promise<string>;
  signGet(key: string, ttlSeconds: number): Promise<string>;
  // The stored object's ETag, or null if there is no object.
  etag(key: string): Promise<string | null>;
  // Succeeds when there is no object.
  delete(key: string): Promise<void>;
};

const URL_TTL_SECONDS = 300;

let store: BlobStore | undefined;

export function setBlobStore(s: BlobStore): void {
  store = s;
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function createS3Store(config: {
  endpoint: string;
  bucket: string;
  keyId: string;
  secret: string;
}): BlobStore {
  // "s3.us-east-005.backblazeb2.com" -> signing region "us-east-005"
  const region = config.endpoint.split(".")[1];
  const client = new AwsClient({
    accessKeyId: config.keyId,
    secretAccessKey: config.secret,
    service: "s3",
    region,
  });
  const url = (key: string) =>
    `https://${config.endpoint}/${config.bucket}/${key}`;
  const presign = async (method: string, key: string, ttl: number) =>
    (
      await client.sign(`${url(key)}?X-Amz-Expires=${ttl}`, {
        method,
        aws: { signQuery: true },
      })
    ).url;

  return {
    signPut: (key, ttl) => presign("PUT", key, ttl),
    signGet: (key, ttl) => presign("GET", key, ttl),
    etag: async (key) => {
      const res = await client.fetch(url(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Blob HEAD failed: ${res.status}`);
      return res.headers.get("ETag");
    },
    delete: async (key) => {
      const res = await client.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) {
        throw new Error(`Blob DELETE failed: ${res.status}`);
      }
    },
  };
}

function getStore(): BlobStore {
  if (!store) {
    store = createS3Store({
      endpoint: env("BLOB_ENDPOINT"),
      bucket: env("BLOB_BUCKET"),
      keyId: env("BLOB_KEY_ID"),
      secret: env("BLOB_SECRET"),
    });
  }
  return store;
}

// The key comes from the authenticated user id only, never from client input,
// so one user cannot name another's archive.
function archiveKey(userId: string): string {
  return `archives/${userId}`;
}

export async function signUploadUrl(
  userId: string,
): Promise<{ url: string; expiresAt: string }> {
  const url = await getStore().signPut(archiveKey(userId), URL_TTL_SECONDS);
  return {
    url,
    expiresAt: new Date(Date.now() + URL_TTL_SECONDS * 1000).toISOString(),
  };
}

export function signDownloadUrl(userId: string): Promise<string> {
  return getStore().signGet(archiveKey(userId), URL_TTL_SECONDS);
}

export function archiveEtag(userId: string): Promise<string | null> {
  return getStore().etag(archiveKey(userId));
}

export function deleteArchive(userId: string): Promise<void> {
  return getStore().delete(archiveKey(userId));
}
