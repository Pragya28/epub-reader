import { handleSetup } from "../backend/handlers/setup.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleSetup(req);
