import { beforeEach, describe, expect, it } from "vitest";

import { writeCredentials } from "@/services/sync/sync-credentials";
import { statusOf, syncStore } from "../sync-store";

const DAY = 24 * 60 * 60 * 1000;
const SYNCED = "2026-12-01T00:00:00.000Z";
const credentials = {
  userId: "u1",
  keyCode: "K",
  token: "t",
  lastSyncedAt: SYNCED,
  deviceCount: 2,
};

describe("statusOf", () => {
  const synced = Date.parse(SYNCED);

  it("is unregistered without credentials", () => {
    expect(statusOf(null, synced)).toBe("unregistered");
  });

  it("is healthy before a full week has passed", () => {
    expect(statusOf(credentials, synced + 7 * DAY - 1)).toBe("healthy");
  });

  it("is expired once a full week has passed", () => {
    expect(statusOf(credentials, synced + 7 * DAY)).toBe("expired");
  });

  it("is healthy when set up but never synced", () => {
    expect(
      statusOf({ ...credentials, lastSyncedAt: null }, synced + 30 * DAY),
    ).toBe("healthy");
  });
});

describe("syncStore", () => {
  beforeEach(() => {
    localStorage.clear();
    syncStore.setState({ inProgress: false, conflicts: null });
    syncStore.getState().refresh();
  });

  it("reads stored credentials, as after a reload", () => {
    writeCredentials(credentials);
    syncStore.getState().refresh(Date.parse(SYNCED) + DAY);
    expect(syncStore.getState()).toMatchObject({
      status: "healthy",
      userId: "u1",
      lastSyncedAt: SYNCED,
      deviceCount: 2,
    });
  });

  it("is unregistered with nothing stored", () => {
    expect(syncStore.getState()).toMatchObject({
      status: "unregistered",
      userId: null,
      lastSyncedAt: null,
      deviceCount: null,
    });
  });

  it("stays expired after a failure until the next refresh", () => {
    writeCredentials(credentials);
    syncStore.getState().refresh(Date.parse(SYNCED) + DAY);
    syncStore.getState().markExpired();
    expect(syncStore.getState().status).toBe("expired");

    writeCredentials({
      ...credentials,
      lastSyncedAt: "2026-12-02T00:00:00.000Z",
    });
    syncStore.getState().refresh(Date.parse("2026-12-02T00:00:00.000Z"));
    expect(syncStore.getState().status).toBe("healthy");
  });

  it("holds the in-progress flag and pending conflicts", () => {
    const conflict = {
      localId: "b1",
      title: "Emma",
      localChapter: 1,
      localTotal: 9,
      backupChapter: 4,
      backupTotal: 9,
    };
    syncStore.getState().setInProgress(true);
    syncStore.getState().setConflicts([conflict]);
    expect(syncStore.getState()).toMatchObject({
      inProgress: true,
      conflicts: [conflict],
    });
  });
});
