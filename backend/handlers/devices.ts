import { DEVICE_ID_HEADER } from "../../contracts/authenticated.js";
import {
  devicesRequestSchema,
  type DevicesResponse,
} from "../../contracts/devices.js";
import { peek } from "../auth/auth.js";
import { getUser, listDevices } from "../db/db.js";
import { parseBody, withAuth } from "./http.js";

export const handleDevices = withAuth(
  async (req, { userId }): Promise<DevicesResponse | Response> => {
    const body = await parseBody(req, devicesRequestSchema);
    if ("response" in body) return body.response;

    const current = req.headers.get(DEVICE_ID_HEADER);
    const [user, devices] = await Promise.all([
      getUser(userId),
      listDevices(userId),
    ]);
    return {
      devices: devices.map((d) => ({
        deviceId: d.device_id,
        label: d.label,
        firstSeenAt: d.first_seen_at.toISOString(),
        lastSeenAt: d.last_seen_at.toISOString(),
        current: d.device_id === current,
      })),
      isFirstUser: !user!.invited,
    };
  },
  // Opening Settings must not keep a device signed in.
  peek,
);
