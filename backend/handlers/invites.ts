import { INVITE_EXPIRY_MS } from "../../contracts/auth-constants.js";
import type { InvitesResponse } from "../../contracts/invites.js";
import { generateInviteCode, hashInviteCode } from "../auth/invite-code.js";
import { insertInvite } from "../db/db.js";
import { withAuth } from "./http.js";

export const handleInvites = withAuth(
  async (_req, { userId }, now): Promise<InvitesResponse> => {
    const code = generateInviteCode();
    const invite = await insertInvite({
      code_hash: hashInviteCode(code),
      created_by: userId,
      created_at: now,
      expires_at: new Date(now.getTime() + INVITE_EXPIRY_MS),
    });
    return { code, expiresAt: invite.expires_at.toISOString() };
  },
);
