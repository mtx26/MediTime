import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { config } from "../config.js";
import * as authSchema from "./auth-schema.js";
import * as schema from "./schema.js";

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: config.dbPoolMax,
});

export const db = drizzle(pool, { schema: { ...schema, ...authSchema } });
export type Db = typeof db;
