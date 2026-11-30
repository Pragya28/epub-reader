// @vitest-environment node
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { errorResponseSchema } from "../../../contracts/errors";
import { invitesResponseSchema } from "../../../contracts/invites";
import { pullResponseSchema } from "../../../contracts/pull";
import {
  pushConfirmResponseSchema,
  pushRequestResponseSchema,
} from "../../../contracts/push";
import { setupResponseSchema } from "../../../contracts/setup";
import { setBlobStore } from "../../blob/blob";
import { getDevice, getSyncState } from "../../db/db";
import { createMemoryBlobStore } from "../../tests/memory-blob";
import { createTestDb } from "../../tests/test-db";
import { handleInvites } from "../invites";
import { handlePull } from "../pull";
import { handlePush } from "../push";
import { handleSetup } from "../setup";

const NOW = new Date("2026-09-28T10:00:00.000Z");
const IDLE_EXPIRED = new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000);

type User = { userId: string; headers: Record<string, string> };

let pg: PGlite;
let store: ReturnType<typeof createMemoryBlobStore>;
let a: User;
let b: User;

function request(headers: Record<string, string>, body?: unknown) {
  return new Request("http://x/api", {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function setup(deviceId: string, inviteCode?: string): Promise<User> {
  const res = await handleSetup(
    request({}, { deviceId, label: "L", proof: "p", inviteCode }),
    NOW,
  );
  const { token } = setupResponseSchema.parse(await res.json());
  return {
    userId: (await getDevice(deviceId))!.user_id,
    headers: { "X-Device-Id": deviceId, Authorization: `Bearer ${token}` },
  };
}

const pull = (user: User, body?: unknown) =>
  handlePull(request(user.headers, body), NOW);
const push = (user: User, body: unknown) =>
  handlePush(request(user.headers, body), NOW);

async function okBody(res: Response): Promise<unknown> {
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  return res.json();
}

async function expectError(res: Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(errorResponseSchema.parse(await res.json()).error.code).toBe(code);
}

const lastSyncedAt = async (user: User) =>
  (await getSyncState(user.userId))!.last_synced_at;

beforeAll(async () => {
  pg = await createTestDb();
  a = await setup("d1");
  const invite = await handleInvites(request(a.headers), NOW);
  b = await setup("d2", invitesResponseSchema.parse(await invite.json()).code);
});
beforeEach(async () => {
  store = createMemoryBlobStore();
  setBlobStore(store);
  await pg.query("UPDATE sync_state SET last_synced_at = NULL");
});
afterAll(async () => {
  await pg.close();
});

describe("pull and push", () => {
  it("pull returns nothing yet before any push", async () => {
    const body = pullResponseSchema.parse(await okBody(await pull(a)));
    expect(body).toEqual({ lastSyncedAt: null });
  });

  it("moves last_synced_at only on a confirmed upload", async () => {
    const requested = pushRequestResponseSchema.parse(
      await okBody(await push(a, { step: "request" })),
    );
    expect(requested.uploadUrl).toContain(`archives/${a.userId}`);
    expect(await lastSyncedAt(a)).toBeNull();

    const etag = store.upload(`archives/${a.userId}`);
    const confirmed = pushConfirmResponseSchema.parse(
      await okBody(await push(a, { step: "confirm", etag })),
    );
    expect(confirmed.lastSyncedAt).toBe(NOW.toISOString());
    expect(await lastSyncedAt(a)).toEqual(NOW);

    const pulled = pullResponseSchema.parse(await okBody(await pull(a)));
    expect(pulled.lastSyncedAt).toBe(NOW.toISOString());
    expect(pulled.downloadUrl).toContain(`archives/${a.userId}`);
  });

  it("rejects a confirm with no uploaded object", async () => {
    await expectError(
      await push(a, { step: "confirm", etag: '"1"' }),
      400,
      "invalid_request",
    );
    expect(await lastSyncedAt(a)).toBeNull();
  });

  it("rejects a confirm whose ETag is not the stored archive's", async () => {
    const stale = store.upload(`archives/${a.userId}`);
    store.upload(`archives/${a.userId}`);
    await expectError(
      await push(a, { step: "confirm", etag: stale }),
      400,
      "invalid_request",
    );
    expect(await lastSyncedAt(a)).toBeNull();
  });

  it("rejects a malformed push body", async () => {
    for (const body of [undefined, {}, { step: "confirm" }, { step: "x" }]) {
      await expectError(await push(a, body), 400, "invalid_request");
    }
  });

  it("never gives one user another user's archive", async () => {
    const etag = store.upload(`archives/${a.userId}`);
    await okBody(await push(a, { step: "confirm", etag }));
    const forged = { userId: a.userId, key: `archives/${a.userId}` };

    expect(await okBody(await pull(b, forged))).toEqual({
      lastSyncedAt: null,
    });
    const requested = pushRequestResponseSchema.parse(
      await okBody(await push(b, { step: "request", ...forged })),
    );
    expect(requested.uploadUrl).toContain(`archives/${b.userId}`);
    expect(requested.uploadUrl).not.toContain(a.userId);
    await expectError(
      await push(b, { step: "confirm", etag, ...forged }),
      400,
      "invalid_request",
    );
    expect(await lastSyncedAt(b)).toBeNull();
  });

  it("answers an unexpected failure with server_error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    store.etag = async () => {
      throw new Error("provider down");
    };
    await expectError(
      await push(a, { step: "confirm", etag: '"1"' }),
      500,
      "server_error",
    );
    expect(log).toHaveBeenCalled();
    expect(await lastSyncedAt(a)).toBeNull();
    log.mockRestore();
  });

  it.each([
    ["pull", handlePull],
    ["push", handlePush],
  ])("%s rejects bad and idle-expired credentials", async (_name, handle) => {
    const body = { step: "request" };
    for (const headers of [
      {},
      { "X-Device-Id": "d1", Authorization: "Bearer nope" },
    ] as Record<string, string>[]) {
      await expectError(
        await handle(request(headers, body), NOW),
        401,
        "invalid_credentials",
      );
    }
    await expectError(
      await handle(request(a.headers, body), IDLE_EXPIRED),
      401,
      "token_expired",
    );
  });
});
