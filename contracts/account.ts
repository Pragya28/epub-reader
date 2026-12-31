import { z } from "zod";

import { authenticatedResponseSchema } from "./authenticated.js";

export const accountRequestSchema = z.object({ action: z.literal("delete") });
export type AccountRequest = z.infer<typeof accountRequestSchema>;

export const accountResponseSchema = authenticatedResponseSchema;
export type AccountResponse = z.infer<typeof accountResponseSchema>;
