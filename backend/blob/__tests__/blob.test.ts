import { afterEach, describe, expect, it } from "vitest";

import { createMemoryBlobStore } from "../../tests/memory-blob.js";
import {
  archiveEtag,
  createS3Store,
  setBlobStore,
  signDownloadUrl,
  signUploadUrl,
} from "../blob.js";

describe("blob module", () => {
  afterEach(() => setBlobStore(createMemoryBlobStore()));

  it("derives the key from the user id and reflects uploads", async () => {
    const store = createMemoryBlobStore();
    setBlobStore(store);

    expect(await archiveEtag("user-a")).toBeNull();
    const etag = store.upload("archives/user-a");
    expect(await archiveEtag("user-a")).toBe(etag);
    expect(await archiveEtag("user-b")).toBeNull();
    expect(await signDownloadUrl("user-a")).toContain("archives/user-a");
    expect((await signUploadUrl("user-b")).url).toContain("archives/user-b");
  });

  it("signs a path-style presigned URL with an expiry", async () => {
    const s3 = createS3Store({
      endpoint: "s3.us-east-005.backblazeb2.com",
      bucket: "librune-archives",
      keyId: "id",
      secret: "secret",
    });
    const url = new URL(await s3.signPut("archives/u1", 300));

    expect(url.host).toBe("s3.us-east-005.backblazeb2.com");
    expect(url.pathname).toBe("/librune-archives/archives/u1");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(url.searchParams.get("X-Amz-Credential")).toContain("us-east-005");
  });
});
