// What a failed backend call looks like to the code above it. Contract imports
// are types only, so zod stays out of the bundle (D6).
import type { ErrorCode } from "@contracts/errors";

// A Record, so typecheck fails if the contract gains or drops a code.
const ERROR_CODES: Record<ErrorCode, true> = {
  invalid_request: true,
  invite_required: true,
  invite_invalid: true,
  registration_rejected: true,
  device_exists: true,
  token_expired: true,
  invalid_credentials: true,
  device_removed: true,
  not_expired: true,
  server_error: true,
};

// The server answered with an error, or with a body that can't be read.
export class ApiError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, options?: ErrorOptions) {
    super(`Sync request failed: ${code}`, options);
    this.name = "ApiError";
    this.code = code;
  }
}

// The server could not be reached, or the connection dropped.
export class NetworkError extends Error {
  constructor(options?: ErrorOptions) {
    super("Couldn't reach the sync server.", options);
    this.name = "NetworkError";
  }
}

// Some books didn't restore, so nothing was pushed: the remote copy still has
// them.
export class PartialMergeError extends Error {
  readonly failed: number;

  constructor(failed: number) {
    super(`Couldn't restore ${failed} book(s), so nothing was uploaded.`);
    this.name = "PartialMergeError";
    this.failed = failed;
  }
}

// Turns an error response body into an ApiError. Anything that isn't a known
// D10 code becomes `server_error`.
export function toApiError(body: unknown): ApiError {
  const code = (body as { error?: { code?: unknown } } | null | undefined)
    ?.error?.code;
  return new ApiError(
    typeof code === "string" && Object.hasOwn(ERROR_CODES, code)
      ? (code as ErrorCode)
      : "server_error",
  );
}
