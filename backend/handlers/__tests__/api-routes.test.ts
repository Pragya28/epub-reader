// @vitest-environment node
// Vercel calls a route with a second context argument. It must never reach a
// handler's `now` parameter.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { setupResponseSchema } from "../../../contracts/setup";
import { POST as invites } from "../../../api/invites";
import { POST as setup } from "../../../api/setup";
import { createTestDb } from "../../tests/test-db";

let pg: PGlite;
beforeAll(async () => {
  pg = await createTestDb();
});
afterAll(async () => {
  await pg.close();
});

type Route = (req: Request, context: unknown) => Promise<Response>;
const call = (route: unknown, init: RequestInit) =>
  (route as Route)(new Request("http://x/api", { method: "POST", ...init }), {
    cache: {},
  });

describe("api routes", () => {
  it("ignore the platform's second argument", async () => {
    const created = await call(setup, {
      body: JSON.stringify({ deviceId: "d1", label: "L", proof: "p" }),
    });
    expect(created.status).toBe(200);
    const { token } = setupResponseSchema.parse(await created.json());

    const invited = await call(invites, {
      headers: { "X-Device-Id": "d1", Authorization: `Bearer ${token}` },
    });
    expect(invited.status).toBe(200);
  });
});
