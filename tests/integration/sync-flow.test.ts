// @vitest-environment node
// The whole surface as a client uses it: encrypt, push, pull, add a device.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { pullResponseSchema } from "../../contracts/pull";
import {
  pushConfirmResponseSchema,
  pushRequestResponseSchema,
} from "../../contracts/push";
import { registerResponseSchema } from "../../contracts/register";
import { setupResponseSchema } from "../../contracts/setup";
import {
  decryptArchive,
  encryptArchive,
  generateKey,
} from "../../src/services/backup/backup-encryption";
import {
  decodeKey,
  encodeKey,
} from "../../src/services/backup/encryption-key-code";
import { deriveRegistrationProof } from "../../src/services/backup/registration-proof";
import { setBlobStore } from "../../backend/blob/blob";
import { createMemoryBlobStore } from "../../backend/tests/memory-blob";
import { createTestDb } from "../../backend/tests/test-db";
import { handlePull } from "../../backend/handlers/pull";
import { handlePush } from "../../backend/handlers/push";
import { handleRegister } from "../../backend/handlers/register";
import { handleSetup } from "../../backend/handlers/setup";

let pg: PGlite;
const store = createMemoryBlobStore();

beforeAll(async () => {
  pg = await createTestDb();
  setBlobStore(store);
});
afterAll(async () => {
  await pg.close();
});

function request(body?: unknown, headers: Record<string, string> = {}) {
  return new Request("http://x/api", {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function ok(res: Promise<Response>): Promise<unknown> {
  const done = await res;
  expect(done.status).toBe(200);
  return done.json();
}

const auth = (deviceId: string, token: string) => ({
  "X-Device-Id": deviceId,
  Authorization: `Bearer ${token}`,
});

async function pullArchive(
  headers: Record<string, string>,
  key: Uint8Array<ArrayBuffer>,
) {
  const { downloadUrl } = pullResponseSchema.parse(
    await ok(handlePull(request(undefined, headers))),
  );
  return decryptArchive(store.download(downloadUrl!), key);
}

describe("sync flow", () => {
  it("a second device registers with the key and pulls what the first pushed", async () => {
    const key = generateKey();
    const archive = new TextEncoder().encode("the library archive");

    const setup = setupResponseSchema.parse(
      await ok(
        handleSetup(
          request({
            deviceId: "first",
            label: "Laptop",
            proof: await deriveRegistrationProof(key),
          }),
        ),
      ),
    );
    const first = auth("first", setup.token);

    const { uploadUrl } = pushRequestResponseSchema.parse(
      await ok(handlePush(request({ step: "request" }, first))),
    );
    const etag = store.upload(
      uploadUrl.replace("memory://put/", ""),
      await encryptArchive(archive, key),
    );
    pushConfirmResponseSchema.parse(
      await ok(handlePush(request({ step: "confirm", etag }, first))),
    );
    expect(await pullArchive(first, key)).toEqual(archive);

    // The user carries the userId and the key code to the second device.
    const carried = await decodeKey(await encodeKey(key));
    const registered = registerResponseSchema.parse(
      await ok(
        handleRegister(
          request({
            userId: setup.userId,
            deviceId: "second",
            label: "Phone",
            proof: await deriveRegistrationProof(carried),
          }),
        ),
      ),
    );
    expect(
      await pullArchive(auth("second", registered.token), carried),
    ).toEqual(archive);
  });
});
