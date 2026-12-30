import { describe, expect, it } from "vitest";

import {
  DecryptionError,
  WrongKeyError,
} from "@/services/backup/backup-encryption";
import { BackupFormatError } from "@/services/backup/backup-types";

import { ApiError, NetworkError, PartialMergeError } from "../sync-errors";
import { syncFailureOf } from "../sync-outcome";

describe("syncFailureOf", () => {
  it.each([
    [new NetworkError(), "network"],
    [new ApiError("token_expired"), "expired"],
    [new ApiError("invalid_credentials"), "rejoin"],
    [new ApiError("device_removed"), "rejoin"],
    [new WrongKeyError(), "key_mismatch"],
    [new DecryptionError("truncated"), "unreadable"],
    [new BackupFormatError("newer version"), "unreadable"],
    [new PartialMergeError(1), "partial_merge"],
    [new ApiError("server_error"), "server"],
    [new ApiError("invalid_request"), "server"],
    [new ApiError("invite_required"), null],
    [new Error("disk full"), null],
  ])("reports %s as %s", (error, outcome) => {
    expect(syncFailureOf(error)).toBe(outcome);
  });
});
