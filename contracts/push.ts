import { z } from "zod";

import { authenticatedResponseSchema } from "./authenticated.js";

// Two steps so `last_synced_at` moves only after the upload is confirmed.
export const pushRequestSchema = z.object({
  step: z.enum(["request", "confirm"]),
});
export type PushRequest = z.infer<typeof pushRequestSchema>;

export const pushRequestResponseSchema = authenticatedResponseSchema.extend({
  uploadUrl: z.url(),
  expiresAt: z.iso.datetime(),
});
export type PushRequestResponse = z.infer<typeof pushRequestResponseSchema>;

export const pushConfirmResponseSchema = authenticatedResponseSchema.extend({
  lastSyncedAt: z.iso.datetime(),
});
export type PushConfirmResponse = z.infer<typeof pushConfirmResponseSchema>;
