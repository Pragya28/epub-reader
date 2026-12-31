# Blob storage: Backblaze B2

## What and why

**What.** Each user's encrypted library archive is one object in a private Backblaze B2 bucket (`librune-archives`, endpoint `s3.us-east-005.backblazeb2.com`). The client uploads and downloads it directly through short-lived presigned URLs issued by the `push` and `pull` functions; the archive never passes through a function body. The object is ciphertext — the encryption key never reaches the server or the bucket.

**Why this one.**

- Presigned URLs with a real expiry, over the S3-compatible API.
- Free tier (about 10 GB) with no payment card required, and egress free up to roughly three times the stored data — enough for whole-library syncs of tens of MB per device.
- The S3-compatible API makes the provider swappable.

**Alternatives rejected.**

- **Cloudflare R2** — the best fit on paper (no egress fees, same S3 API), but enabling R2 requires a payment card on file.
- **Vercel Blob** — one fewer account, but egress counts against Vercel bandwidth, the signed-download story was unconfirmed, and it is not portable.
- **AWS S3** — same API but egress is charged and setup (IAM) is heavier.

## Setting up a bucket

Sign in with `b2 account authorize` (master key), then run `scripts/setup-b2.sh <bucket-name> <app-origin>`. It creates a private, encrypted bucket with the CORS rule in `cors.json` for that origin, keeps only the last version of each object, creates a key limited to the bucket with `readFiles`, `writeFiles` and `deleteFiles`, and prints the four `BLOB_*` variables the functions read. Run it once per bucket.

## Coupling points

| Coupling               | Where                                                                                             | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credentials and bucket | Env vars: endpoint, bucket name, key id, application key (names fixed when `backend/blob/` lands) | Created in the Backblaze dashboard; the application key is scoped to this one bucket with read and write access (including `writeFiles` and `deleteFiles`, which account deletion relies on) and has no expiry.                                                                                                                                                                                                                                                                                      |
| Signing                | `backend/blob/` only                                                                              | The one module that imports `aws4fetch` and knows the endpoint (`https://s3.us-east-005.backblazeb2.com`, signing region `us-east-005`). Exposes sign-upload, sign-download, object-ETag and delete, behind a seam so tests use an in-memory fake.                                                                                                                                                                                                                                                   |
| Object key             | Derived from `userId` only                                                                        | Never from client input, so one user cannot request another's archive.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| CORS                   | Bucket CORS rule (S3-compatible API)                                                              | The browser PUTs/GETs the bucket directly, so `https://librune.vercel.app` and `http://localhost:5173` are allowed for `PUT`, `GET` and `HEAD`, with `content-type` accepted and `ETag` exposed (`push` step 2 needs it). The dashboard's single-origin option allows only `GET`/`HEAD`, so the rule in `cors.json` is applied with the B2 CLI: `b2 bucket update --cors-rules "$(cat docs/infra-migration/cors.json)" librune-archives allPrivate`. Saving the dashboard CORS dialog overwrites it. |
| Old versions           | Bucket lifecycle rule                                                                             | Keep only the last version (`daysFromHidingToDeleting: 1`). Without it every sync leaves the previous archive behind, and an S3 `DELETE` only hides the object. B2 removes hidden versions about a day later, on its daily run. A destination provider needs its equivalent rule.                                                                                                                                                                                                                    |
| Confirming an upload   | `push` step 2                                                                                     | Compares the ETag the client got from its upload with the stored object's (S3 `HEAD`) before `last_synced_at` moves.                                                                                                                                                                                                                                                                                                                                                                                 |
| Client                 | `src/services/sync/` (Sprint 3)                                                                   | Uses the returned URLs with plain `fetch`; knows nothing about the provider.                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Rules that keep it portable

- Only S3-API operations (presigned `PUT`/`GET`, `HEAD`, `DELETE`) — no B2-only features such as the B2 native API.
- Only `backend/blob/` imports the signer or reads the blob env vars.
- URLs are opaque to the client.

## Migration procedure

1. Create the destination bucket and a scoped credential; apply the equivalent CORS rule.
2. Copy every object under the same keys (`rclone` or any S3 sync tool).
3. Point the env vars at the destination; if it is S3-compatible only the endpoint and credentials change.
4. A non-S3 destination means rewriting `backend/blob/` against its signing mechanism; the handlers and client are unchanged.
5. Verify with one device: pull, then push, then pull.

## What does not change

Encryption, the archive format, the `pull`/`push` contracts, and the database. A client holding the right key can decrypt the object wherever it lives.
