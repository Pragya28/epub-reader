// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { devicesResponseSchema } from "../../../contracts/devices";
import { errorResponseSchema } from "../../../contracts/errors";
import { invitesResponseSchema } from "../../../contracts/invites";
import { setupResponseSchema } from "../../../contracts/setup";
import { createTestDb } from "../../tests/test-db";
import { handleDevices } from "../devices";
import { handleInvites } from "../invites";
import { handleRecover } from "../recover";
import { handleRegister } from "../register";
import { handleSetup } from "../setup";

const NOW = new Date("2026-09-28T10:00:00.000Z");
const LATER = new Date("2026-09-29T10:00:00.000Z");
let pg: PGlite;
let userId: string;
let first: Record<string, string>;
let invited: Record<string, string>;

function post(name: string, body: object, headers?: Record<string, string>) {
  return new Request(`http://x/api/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function auth(deviceId: string, token: string) {
  return { "X-Device-Id": deviceId, Authorization: `Bearer ${token}` };
}

async function setUp(deviceId: string, inviteCode?: string) {
  const res = await handleSetup(
    post("setup", { deviceId, label: deviceId, proof: "p", inviteCode }),
    NOW,
  );
  return setupResponseSchema.parse(await res.json());
}

beforeAll(async () => {
  pg = await createTestDb();
  const owner = await setUp("phone");
  userId = owner.userId;
  first = auth("phone", owner.token);
  await handleRegister(
    post("register", { userId, deviceId: "laptop", label: "L2", proof: "p" }),
    LATER,
  );
  const invite = invitesResponseSchema.parse(
    await (await handleInvites(post("invites", {}, first), NOW)).json(),
  );
  invited = auth("other", (await setUp("other", invite.code)).token);
});
afterAll(async () => {
  await pg.close();
});

function days(n: number) {
  return new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000);
}

function listAt(headers: Record<string, string>, now: Date) {
  return handleDevices(post("devices", { action: "list" }, headers), now);
}

async function phoneRow() {
  return (await pg.query("SELECT * FROM devices WHERE device_id = 'phone'"))
    .rows[0];
}

async function list(headers: Record<string, string>) {
  const res = await listAt(headers, LATER);
  return devicesResponseSchema.parse(await res.json());
}

describe("devices list", () => {
  it("lists only the caller's devices, oldest first, marking the caller", async () => {
    const body = await list(first);
    expect(body.isFirstUser).toBe(true);
    expect(body.devices).toEqual([
      {
        deviceId: "phone",
        label: "phone",
        firstSeenAt: NOW.toISOString(),
        lastSeenAt: NOW.toISOString(),
        current: true,
      },
      {
        deviceId: "laptop",
        label: "L2",
        firstSeenAt: LATER.toISOString(),
        lastSeenAt: LATER.toISOString(),
        current: false,
      },
    ]);
  });

  it("says an invited user isn't the first", async () => {
    const body = await list(invited);
    expect(body.isFirstUser).toBe(false);
    expect(body.devices.map((d) => d.deviceId)).toEqual(["other"]);
  });

  it("writes nothing, even with a rotation due", async () => {
    const before = await phoneRow();
    const res = await listAt(first, days(5));
    expect(devicesResponseSchema.parse(await res.json()).token).toBeUndefined();
    expect(await phoneRow()).toEqual(before);
  });

  it("accepts the previous token without ending its grace", async () => {
    await pg.query(
      "UPDATE devices SET prev_token_hash = token_hash, token_hash = 'next' WHERE device_id = 'phone'",
    );
    const before = await phoneRow();
    expect((await listAt(first, LATER)).status).toBe(200);
    expect(await phoneRow()).toEqual(before);
    await pg.query(
      "UPDATE devices SET token_hash = prev_token_hash, prev_token_hash = NULL WHERE device_id = 'phone'",
    );
  });

  it("rejects an idle-expired caller", async () => {
    const res = await listAt(invited, days(30));
    expect(errorResponseSchema.parse(await res.json()).error.code).toBe(
      "token_expired",
    );
  });

  it("rejects an unknown action and missing credentials", async () => {
    for (const [body, headers, code] of [
      [{ action: "nope" }, first, "invalid_request"],
      [{ action: "list" }, {}, "invalid_credentials"],
    ] as const) {
      const res = await handleDevices(post("devices", body, headers), LATER);
      expect(errorResponseSchema.parse(await res.json()).error.code).toBe(code);
    }
  });
});

describe("devices remove", () => {
  function remove(headers: Record<string, string>, deviceId: string) {
    return handleDevices(
      post("devices", { action: "remove", deviceId }, headers),
      LATER,
    );
  }

  async function ids() {
    const res = await pg.query<{ device_id: string }>(
      "SELECT device_id FROM devices ORDER BY device_id",
    );
    return res.rows.map((r) => r.device_id);
  }

  it("leaves another user's device in place", async () => {
    expect((await remove(invited, "laptop")).status).toBe(200);
    expect(await ids()).toEqual(["laptop", "other", "phone"]);
  });

  it("removes one of the caller's devices and counts as activity", async () => {
    await pg.query(
      "UPDATE devices SET last_seen_at = $1 WHERE device_id = 'phone'",
      [NOW],
    );
    expect((await remove(first, "laptop")).status).toBe(200);
    expect(await ids()).toEqual(["other", "phone"]);
    expect(await phoneRow()).toMatchObject({ last_seen_at: LATER });
  });

  it("removes the calling device, whose token and recovery are then refused", async () => {
    expect((await remove(first, "phone")).status).toBe(200);
    expect(await ids()).toEqual(["other"]);
    const res = await listAt(first, LATER);
    expect(errorResponseSchema.parse(await res.json()).error.code).toBe(
      "device_removed",
    );
    const recovery = await handleRecover(post("recover", {}, first), days(30));
    expect(errorResponseSchema.parse(await recovery.json()).error.code).toBe(
      "device_removed",
    );
  });
});
