import { handleRegister } from "../backend/handlers/register.js";

// Only the request: Vercel passes a second argument the handler would read as `now`.
export const POST = (req: Request) => handleRegister(req);
