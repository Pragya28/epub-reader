// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { errorResponseSchema } from "../../../contracts/errors";
import { invitesResponseSchema } from "../../../contracts/invites";
import { setupResponseSchema } from "../../../contracts/setup";
import { setBlobStore } from "../../blob/blob";
import { createMemoryBlobStore } from "../../tests/memory-blob";
import { createTestDb } from "../../tests/test-db";
import { handleAccount } from "../account";
import { handleInvites } from "../invites";
import { handleSetup } from "../setup";

const NOW = new Date("2026-09-28T10:00:00.000Z");
let pg: PGlite;
let store: ReturnType<typeof createMemoryBlobStore>;
let first: User;
let invited: User;

interface User {
  userId: string;
  headers: Record<string, string>;
}

function post(name: string, body: object, headers?: Record<string, string>) {
  return new Request(`http://x/api/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function setUp(deviceId: string, inviteCode?: string) {
  const res = await handleSetup(
    post("setup", { deviceId, label: "L", proof: "p", inviteCode }),
    NOW,
  );
  const { userId, token } = setupResponseSchema.parse(await res.json());
  store.upload(`archives/${userId}`);
  return {
    userId,
    headers: { "X-Device-Id": deviceId, Authorization: `Bearer ${token}` },
  };
}

async function invite(by: User) {
  const res = await handleInvites(post("invites", {}, by.headers), NOW);
  return invitesResponseSchema.parse(await res.json()).code;
}

// The first user invites a second, who invites a third.
beforeEach(async () => {
  pg = await createTestDb();
  store = createMemoryBlobStore();
  setBlobStore(store);
  first = await setUp("first");
  invited = await setUp("invited", await invite(first));
  await setUp("third", await invite(invited));
});
afterEach(async () => {
  await pg.close();
});

function remove(user: User) {
  return handleAccount(
    post("account", { action: "delete" }, user.headers),
    NOW,
  );
}

async function count(sql: string, userId: string) {
  const res = await pg.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM ${sql}`,
    [userId],
  );
  return res.rows[0].n;
}

async function expectGone(user: User) {
  for (const sql of [
    "users WHERE id = $1",
    "sync_state WHERE user_id = $1",
    "devices WHERE user_id = $1",
    "invites WHERE created_by = $1 OR used_by = $1",
  ]) {
    expect(await count(sql, user.userId), sql).toBe(0);
  }
  expect(await store.etag(`archives/${user.userId}`)).toBeNull();
}

describe("account delete", () => {
  it("removes an invited user's rows and archive, and nobody else's", async () => {
    expect((await remove(invited)).status).toBe(200);
    await expectGone(invited);
    const users = await pg.query("SELECT id FROM users");
    expect(users.rows).toHaveLength(2);
    expect(await store.etag(`archives/${first.userId}`)).not.toBeNull();
  });

  it("removes the first user, freeing the uninvited place", async () => {
    expect((await remove(first)).status).toBe(200);
    await expectGone(first);
    await expect(setUp("next")).resolves.toBeDefined();
  });

  it("keeps the account when the archive can't be deleted", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    vi.spyOn(store, "delete").mockRejectedValueOnce(new Error("down"));
    const res = await remove(invited);
    expect(errorResponseSchema.parse(await res.json()).error.code).toBe(
      "server_error",
    );
    expect(await count("users WHERE id = $1", invited.userId)).toBe(1);
    expect((await remove(invited)).status).toBe(200);
  });

  it("rejects missing credentials and an unknown action", async () => {
    for (const [body, headers, code] of [
      [{ action: "delete" }, {}, "invalid_credentials"],
      [{ action: "nope" }, first.headers, "invalid_request"],
    ] as const) {
      const res = await handleAccount(post("account", body, headers), NOW);
      expect(errorResponseSchema.parse(await res.json()).error.code).toBe(code);
    }
    expect(await count("users WHERE id = $1", first.userId)).toBe(1);
  });
});
