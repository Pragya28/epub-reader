import { z } from "zod";

import { authenticatedResponseSchema } from "./authenticated.js";

export const devicesRequestSchema = z.object({ action: z.literal("list") });
export type DevicesRequest = z.infer<typeof devicesRequestSchema>;

export const devicesResponseSchema = authenticatedResponseSchema.extend({
  devices: z.array(
    z.object({
      deviceId: z.string(),
      label: z.string(),
      firstSeenAt: z.iso.datetime(),
      lastSeenAt: z.iso.datetime(),
      // The device making the call.
      current: z.boolean(),
    }),
  ),
  // The first user set up without an invite.
  isFirstUser: z.boolean(),
});
export type DevicesResponse = z.infer<typeof devicesResponseSchema>;
