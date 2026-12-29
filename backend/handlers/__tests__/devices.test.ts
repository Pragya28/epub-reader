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

async function list(headers: Record<string, string>) {
  const res = await handleDevices(
    post("devices", { action: "list" }, headers),
    LATER,
  );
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
        lastSeenAt: LATER.toISOString(),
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
