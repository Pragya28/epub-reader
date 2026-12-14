import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearCredentials,
  getDeviceId,
  readCredentials,
  regenerateDeviceId,
  writeCredentials,
} from "../sync-credentials";

const credentials = {
  userId: "user",
  keyCode: "ABCD",
  token: "token",
  lastSyncedAt: null,
};

describe("sync credentials", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the device id across a reload", async () => {
    const id = getDeviceId();
    vi.resetModules();
    const reloaded = await import("../sync-credentials");
    expect(reloaded.getDeviceId()).toBe(id);
  });

  it("replaces the device id when regenerated", () => {
    const id = getDeviceId();
    const next = regenerateDeviceId();
    expect(next).not.toBe(id);
    expect(getDeviceId()).toBe(next);
  });

  it("stores and clears credentials without touching the device id", () => {
    const id = getDeviceId();
    expect(readCredentials()).toBeNull();
    writeCredentials(credentials);
    expect(readCredentials()).toEqual(credentials);
    clearCredentials();
    expect(readCredentials()).toBeNull();
    expect(getDeviceId()).toBe(id);
  });
});
