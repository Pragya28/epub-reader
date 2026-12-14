import { z } from "zod";

import { authenticatedResponseSchema } from "./authenticated.js";

// Two steps so `last_synced_at` moves only after the upload is confirmed.
// `confirm` carries the ETag from the upload response, so the server can tell
// the stored archive is the one this client uploaded.
export const pushRequestSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("request") }),
  z.object({ step: z.literal("confirm"), etag: z.string().min(1).max(256) }),
]);
export type PushRequest = z.infer<typeof pushRequestSchema>;

export const pushRequestResponseSchema = authenticatedResponseSchema.extend({
  uploadUrl: z.url(),
  expiresAt: z.iso.datetime(),
});
export type PushRequestResponse = z.infer<typeof pushRequestResponseSchema>;

export const pushConfirmResponseSchema = authenticatedResponseSchema.extend({
  lastSyncedAt: z.iso.datetime(),
  deviceCount: z.number().int().positive(),
});
export type PushConfirmResponse = z.infer<typeof pushConfirmResponseSchema>;
