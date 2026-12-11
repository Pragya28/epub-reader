import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../sync-api";
import {
  getDeviceId,
  readCredentials,
  writeCredentials,
} from "../sync-credentials";
import { ApiError, NetworkError } from "../sync-errors";

const fetchMock = vi.fn<typeof fetch>();

function respond(body: object, status = 200) {
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
}

function lastCall() {
  const [url, init] = fetchMock.mock.lastCall!;
  return {
    url,
    headers: init!.headers as Record<string, string>,
    body: init!.body ? JSON.parse(init!.body as string) : undefined,
  };
}

describe("sync api", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", fetchMock);
    writeCredentials({
      userId: "user",
      keyCode: "ABCD",
      token: "old",
      lastSyncedAt: null,
    });
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it.each([
    ["setup", () => api.setup({ label: "Mac", proof: "p" })],
    ["register", () => api.register({ userId: "u", label: "Mac", proof: "p" })],
  ])("%s sends the device id and no token", async (name, call) => {
    respond({ token: "issued" });
    await call();
    expect(lastCall().url).toBe(`/api/${name}`);
    expect(lastCall().body).toMatchObject({
      deviceId: getDeviceId(),
      proof: "p",
    });
    expect(lastCall().headers.Authorization).toBeUndefined();
  });

  it.each([
    ["recover", () => api.recover(), "recover", undefined],
    ["invites", () => api.invites(), "invites", undefined],
    ["pull", () => api.pull(), "pull", undefined],
    ["requestPush", () => api.requestPush(), "push", { step: "request" }],
    [
      "confirmPush",
      () => api.confirmPush('"abc"'),
      "push",
      { step: "confirm", etag: '"abc"' },
    ],
  ])("%s sends the device credentials", async (_, call, endpoint, body) => {
    respond({});
    await call();
    expect(lastCall().url).toBe(`/api/${endpoint}`);
    expect(lastCall().headers).toMatchObject({
      Authorization: "Bearer old",
      "X-Device-Id": getDeviceId(),
    });
    expect(lastCall().body).toEqual(body);
    expect(readCredentials()?.token).toBe("old");
  });

  it("returns the nothing-yet pull as-is", async () => {
    respond({ lastSyncedAt: null });
    await expect(api.pull()).resolves.toEqual({ lastSyncedAt: null });
  });

  it("saves a rotated token and uses it on the next call", async () => {
    respond({ lastSyncedAt: null, token: "new" });
    await api.pull();
    expect(readCredentials()?.token).toBe("new");
    respond({});
    await api.requestPush();
    expect(lastCall().headers.Authorization).toBe("Bearer new");
  });

  it.each([
    [
      "a D10 code",
      Response.json({ error: { code: "token_expired" } }, { status: 401 }),
      "token_expired",
    ],
    [
      "an unknown code",
      Response.json({ error: { code: "toString" } }, { status: 418 }),
      "server_error",
    ],
    [
      "an unreadable body",
      new Response("<html>", { status: 502 }),
      "server_error",
    ],
    ["an unreadable success", new Response("<html>"), "server_error"],
    ["a null success", Response.json(null), "server_error"],
  ])("turns %s into an ApiError", async (_, response, code) => {
    fetchMock.mockResolvedValueOnce(response);
    const error = await api.pull().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code });
  });

  it.each([
    [
      "a rejected fetch",
      () => fetchMock.mockRejectedValueOnce(new TypeError()),
    ],
    [
      "a dropped body",
      () => {
        const body = new ReadableStream({
          start: (c) => c.error(new TypeError()),
        });
        fetchMock.mockResolvedValueOnce(new Response(body));
      },
    ],
  ])("turns %s into a NetworkError", async (_, arrange) => {
    arrange();
    await expect(api.pull()).rejects.toBeInstanceOf(NetworkError);
  });
});
