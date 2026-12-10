import { handleInvites } from "../backend/handlers/invites.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleInvites(req);
