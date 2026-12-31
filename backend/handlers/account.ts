import {
  accountRequestSchema,
  type AccountResponse,
} from "../../contracts/account.js";
import { deleteArchive } from "../blob/blob.js";
import { deleteUser } from "../db/db.js";
import { parseBody, withAuth } from "./http.js";

export const handleAccount = withAuth(
  async (req, { userId }): Promise<AccountResponse | Response> => {
    const body = await parseBody(req, accountRequestSchema);
    if ("response" in body) return body.response;

    // Archive first: if this fails the account is still there to try again,
    // while a user row deleted first would leave an archive nobody can reach.
    await deleteArchive(userId);
    await deleteUser(userId);
    return {};
  },
);
