import { handlePush } from "../backend/handlers/push.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handlePush(req);
