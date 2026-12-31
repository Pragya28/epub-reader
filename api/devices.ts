import { handleDevices } from "../backend/handlers/devices.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleDevices(req);
