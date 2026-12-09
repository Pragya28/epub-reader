import { z } from "zod";

import { authenticatedResponseSchema } from "./authenticated.js";

// Nothing pushed yet: `lastSyncedAt` is null and there is no URL.
export const pullResponseSchema = authenticatedResponseSchema.extend({
  downloadUrl: z.url().optional(),
  lastSyncedAt: z.iso.datetime().nullable(),
});
export type PullResponse = z.infer<typeof pullResponseSchema>;
