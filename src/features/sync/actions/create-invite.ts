import { invites } from "@/services/sync/sync-api";

import { runExclusive } from "./run-exclusive";

export interface Invite {
  code: string;
  expiresAt: string;
}

// Creates a single-use code for a new person. It is returned to be shown once
// and is never stored.
export function createInvite(): Promise<Invite> {
  return runExclusive(async () => {
    const { code, expiresAt } = await invites();
    return { code, expiresAt };
  });
}
