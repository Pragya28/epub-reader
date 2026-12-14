// @vitest-environment node
// jsdom's typed arrays fail Web Crypto's checks.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  decodeKey,
  encodeKey,
  KeyCodeError,
} from "@/services/backup/encryption-key-code";
import { deriveRegistrationProof } from "@/services/backup/registration-proof";

import { getDeviceId, readCredentials } from "../sync-credentials";
import { ApiError } from "../sync-errors";
import { joinSync, setupSync } from "../sync-join";

const fetchMock = vi.fn<typeof fetch>();

function respond(body: object, status = 200) {
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
}

function sentBody(call: number) {
  return JSON.parse(fetchMock.mock.calls[call][1]!.body as string);
}

const deviceExists = { error: { code: "device_exists" } };

describe("joining sync", () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("sets up a new user and stores the key it returns", async () => {
    respond({ userId: "user", token: "token" });
    const keyCode = await setupSync("Mac", "INVITE");
    expect(sentBody(0)).toEqual({
      label: "Mac",
      inviteCode: "INVITE",
      deviceId: getDeviceId(),
      proof: await deriveRegistrationProof(await decodeKey(keyCode)),
    });
    expect(readCredentials()).toEqual({
      userId: "user",
      keyCode,
      token: "token",
      lastSyncedAt: null,
    });
  });

  it("joins with a loosely typed key and stores it normalised", async () => {
    const keyCode = await encodeKey(new Uint8Array(32).fill(7));
    respond({ token: "token" });
    await joinSync("user", keyCode.toLowerCase().replaceAll("-", " "), "Mac");
    expect(sentBody(0).proof).toBe(
      await deriveRegistrationProof(new Uint8Array(32).fill(7)),
    );
    expect(readCredentials()).toMatchObject({ userId: "user", keyCode });
  });

  it("sends nothing for a mistyped key", async () => {
    await expect(joinSync("user", "ABCD", "Mac")).rejects.toBeInstanceOf(
      KeyCodeError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries once with a new device id", async () => {
    respond(deviceExists, 409);
    respond({ userId: "user", token: "token" });
    await setupSync("Mac");
    expect(sentBody(1).deviceId).not.toBe(sentBody(0).deviceId);
    expect(sentBody(1).deviceId).toBe(getDeviceId());
  });

  it("gives up after the retry and stores nothing", async () => {
    respond(deviceExists, 409);
    respond(deviceExists, 409);
    await expect(setupSync("Mac")).rejects.toMatchObject({
      code: "device_exists",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(readCredentials()).toBeNull();
  });

  it("does not retry other errors", async () => {
    respond({ error: { code: "invite_required" } }, 409);
    await expect(setupSync("Mac")).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
