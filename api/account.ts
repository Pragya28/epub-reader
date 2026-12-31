import { handleAccount } from "../backend/handlers/account.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleAccount(req);
