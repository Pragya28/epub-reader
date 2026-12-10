import { handleRecover } from "../backend/handlers/recover.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleRecover(req);
