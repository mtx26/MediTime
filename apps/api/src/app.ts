import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "./db/client.js";

export function createApp(db: Db) {
  return new Hono().get("/status", async (c) => {
    try {
      await db.execute(sql`select 1`);
      return c.json({ status: "ok" });
    } catch {
      // The orchestrator needs a failing status code to stop routing traffic here.
      return c.json({ status: "database_unreachable" }, 503);
    }
  });
}

export type App = ReturnType<typeof createApp>;
