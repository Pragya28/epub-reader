import type { PullResponse } from "../../contracts/pull.js";
import { signDownloadUrl } from "../blob/blob.js";
import { getSyncState } from "../db/db.js";
import { withAuth } from "./http.js";

export const handlePull = withAuth(
  async (_req, { userId }): Promise<PullResponse> => {
    const lastSyncedAt = (await getSyncState(userId))?.last_synced_at;
    if (!lastSyncedAt) return { lastSyncedAt: null };
    return {
      downloadUrl: await signDownloadUrl(userId),
      lastSyncedAt: lastSyncedAt.toISOString(),
    };
  },
);
