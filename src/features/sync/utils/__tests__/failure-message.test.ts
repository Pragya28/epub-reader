import { describe, expect, it } from "vitest";

import {
  DecryptionError,
  WrongKeyError,
} from "@/services/backup/backup-encryption";
import { BackupFormatError } from "@/services/backup/backup-types";
import { KeyCodeError } from "@/services/backup/encryption-key-code";
import {
  ApiError,
  NetworkError,
  PartialMergeError,
} from "@/services/sync/sync-errors";

import { failureMessage } from "../failure-message";

describe("failureMessage", () => {
  it.each([
    ["dropped connection", new NetworkError(), /connection dropped/],
    ["unknown device", new ApiError("invalid_credentials"), /join sync again/],
    ["wrong key", new WrongKeyError(), /key on this device doesn't match/],
    ["damaged archive", new DecryptionError("x"), /Couldn't read/],
    ["newer archive", new BackupFormatError("x"), /Update the app/],
    ["one unrestored book", new PartialMergeError(1), /restore 1 book from/],
    ["several unrestored", new PartialMergeError(3), /restore 3 books from/],
    ["bad invite", new ApiError("invite_invalid"), /invite code isn't valid/],
    [
      "refused join",
      new ApiError("registration_rejected"),
      /user ID or encryption key is wrong/,
    ],
    ["mistyped key", new KeyCodeError("That key has a typo."), /has a typo/],
    ["server error", new ApiError("server_error"), /Something went wrong/],
    ["repeated device id", new ApiError("device_exists"), /Something went/],
    ["full disk", new DOMException("x", "QuotaExceededError"), /Something/],
    ["non-error", undefined, /Something went wrong/],
  ])("explains a %s", (_case, error, message) => {
    expect(failureMessage(error)).toMatch(message);
  });

  it("says nothing when the device has expired", () => {
    expect(failureMessage(new ApiError("token_expired"))).toBeNull();
  });
});
