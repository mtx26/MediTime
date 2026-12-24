import { sql } from "drizzle-orm";
import { user } from "./auth-schema.js";

/** How to call someone. Accounts opened from an e-mailed link have no name until the person sets one. */
export const accountName = sql<string | null>`coalesce(nullif(${user.name}, ''), ${user.email})`;
