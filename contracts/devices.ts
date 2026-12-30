import { z } from "zod";

import {
  authenticatedResponseSchema,
  deviceIdSchema,
} from "./authenticated.js";

export const listDevicesRequestSchema = z.object({ action: z.literal("list") });
export const removeDeviceRequestSchema = z.object({
  action: z.literal("remove"),
  deviceId: deviceIdSchema,
});
export type DevicesRequest = z.infer<
  typeof listDevicesRequestSchema | typeof removeDeviceRequestSchema
>;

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

export const removeDeviceResponseSchema = authenticatedResponseSchema;
export type RemoveDeviceResponse = z.infer<typeof removeDeviceResponseSchema>;
