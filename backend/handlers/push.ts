import {
  pushRequestSchema,
  type PushConfirmResponse,
  type PushRequestResponse,
} from "../../contracts/push.js";
import { DEVICE_IDLE_EXPIRY_MS } from "../../contracts/auth-constants.js";
import { archiveEtag, signUploadUrl } from "../blob/blob.js";
import { countDevicesSeenSince, setLastSyncedAt } from "../db/db.js";
import { errorResponse, parseBody, withAuth } from "./http.js";

export const handlePush = withAuth(
  async (
    req,
    { userId },
    now,
  ): Promise<PushRequestResponse | PushConfirmResponse | Response> => {
    const body = await parseBody(req, pushRequestSchema);
    if ("response" in body) return body.response;

    if (body.data.step === "request") {
      const { url, expiresAt } = await signUploadUrl(userId);
      return { uploadUrl: url, expiresAt };
    }
    if ((await archiveEtag(userId)) !== body.data.etag) {
      return errorResponse(
        "invalid_request",
        "Stored archive does not match the upload",
      );
    }
    const lastSyncedAt = await setLastSyncedAt(userId, now);
    const deviceCount = await countDevicesSeenSince(
      userId,
      new Date(now.getTime() - DEVICE_IDLE_EXPIRY_MS),
    );
    return { lastSyncedAt: lastSyncedAt.toISOString(), deviceCount };
  },
);
