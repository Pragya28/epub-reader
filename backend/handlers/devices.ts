import { DEVICE_ID_HEADER } from "../../contracts/authenticated.js";
import {
  listDevicesRequestSchema,
  removeDeviceRequestSchema,
  type DevicesResponse,
  type RemoveDeviceResponse,
} from "../../contracts/devices.js";
import { peek } from "../auth/auth.js";
import { deleteDevice, getUser, listDevices } from "../db/db.js";
import { parseBody, withAuth } from "./http.js";

const list = withAuth(
  async (req, { userId }): Promise<DevicesResponse | Response> => {
    const body = await parseBody(req, listDevicesRequestSchema);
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

// Answers the same whether or not there was a device to remove, so another
// user's device ids can't be probed.
const remove = withAuth(
  async (req, { userId }): Promise<RemoveDeviceResponse | Response> => {
    const body = await parseBody(req, removeDeviceRequestSchema);
    if ("response" in body) return body.response;

    await deleteDevice(userId, body.data.deviceId);
    return {};
  },
);

// The action picks the handler before authentication, since removing counts as
// activity and listing doesn't.
export async function handleDevices(
  req: Request,
  now = new Date(),
): Promise<Response> {
  const body = (await req
    .clone()
    .json()
    .catch(() => null)) as { action?: unknown } | null;
  return body?.action === "remove" ? remove(req, now) : list(req, now);
}
