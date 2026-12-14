// One wrapper per backend endpoint. Contract imports are types only, so zod
// stays out of the bundle (D6).
import type { InvitesResponse } from "@contracts/invites";
import type { PullResponse } from "@contracts/pull";
import type {
  PushConfirmResponse,
  PushRequest,
  PushRequestResponse,
} from "@contracts/push";
import type { RecoverResponse } from "@contracts/recover";
import type { RegisterRequest, RegisterResponse } from "@contracts/register";
import type { SetupRequest, SetupResponse } from "@contracts/setup";

import {
  getDeviceId,
  readCredentials,
  writeCredentials,
} from "./sync-credentials";
import { ApiError, NetworkError, toApiError } from "./sync-errors";

const DEVICE_ID_HEADER: typeof import("@contracts/authenticated").DEVICE_ID_HEADER =
  "X-Device-Id";

// POSTs to /api/<endpoint> and returns the parsed body. Throws ApiError for an
// error or unreadable response, NetworkError when the request doesn't complete.
async function post<T>(
  endpoint: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<T> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(`/api/${endpoint}`, {
      method: "POST",
      headers: {
        ...headers,
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
    text = await res.text();
  } catch (cause) {
    throw new NetworkError({ cause });
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    throw new ApiError("server_error", { cause });
  }
  if (!res.ok) throw toApiError(data);
  if (typeof data !== "object" || data === null) {
    throw new ApiError("server_error");
  }
  return data as T;
}

// `post` with this device's token and id. A rotated token is saved before the
// caller sees the body.
async function authedPost<T extends { token?: string }>(
  endpoint: string,
  body?: object,
): Promise<T> {
  const credentials = readCredentials();
  if (!credentials) throw new Error("Sync is not set up on this device");
  const data = await post<T>(endpoint, body, {
    Authorization: `Bearer ${credentials.token}`,
    [DEVICE_ID_HEADER]: getDeviceId(),
  });
  if (data.token) writeCredentials({ ...credentials, token: data.token });
  return data;
}

// Creates the user and its first device. Needs an invite code once users exist.
export function setup(body: Omit<SetupRequest, "deviceId">) {
  return post<SetupResponse>("setup", { ...body, deviceId: getDeviceId() });
}

// Adds this device to an existing user, proving it holds the encryption key.
export function register(body: Omit<RegisterRequest, "deviceId">) {
  return post<RegisterResponse>("register", {
    ...body,
    deviceId: getDeviceId(),
  });
}

// Gets a new token for a device that idled out.
export function recover() {
  return authedPost<RecoverResponse>("recover");
}

// Creates a single-use invite code for a new user.
export function invites() {
  return authedPost<InvitesResponse>("invites");
}

// Gets a download URL for the stored archive; `lastSyncedAt` is null if none.
export function pull() {
  return authedPost<PullResponse>("pull");
}

// First push step: gets the URL to upload the archive to.
export function requestPush() {
  const body: PushRequest = { step: "request" };
  return authedPost<PushRequestResponse>("push", body);
}

// Second push step: records the sync once the upload's ETag matches.
export function confirmPush(etag: string) {
  const body: PushRequest = { step: "confirm", etag };
  return authedPost<PushConfirmResponse>("push", body);
}

// A request to a signed storage URL. A bad status and a dropped connection both
// mean the transfer failed, so both are NetworkError.
async function transfer(url: string, init?: RequestInit) {
  try {
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`Transfer failed: ${res.status}`);
    return { headers: res.headers, bytes: await res.arrayBuffer() };
  } catch (cause) {
    throw new NetworkError({ cause });
  }
}

// Uploads the encrypted archive and returns its ETag, quotes included, which
// `confirmPush` sends back.
export async function uploadArchive(
  url: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const { headers } = await transfer(url, { method: "PUT", body: bytes });
  const etag = headers.get("ETag");
  if (!etag) throw new NetworkError();
  return etag;
}

// Downloads the encrypted archive.
export async function downloadArchive(
  url: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const { bytes } = await transfer(url);
  return new Uint8Array(bytes);
}
