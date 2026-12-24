import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Auth } from "./auth.js";
import { config } from "./config.js";
import type { Db } from "./db/client.js";

export function createApp(db: Db, auth: Auth) {
  return new Hono()
    .use("/api/*", cors({ origin: config.trustedOrigins, credentials: true }))
    .on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
    .get("/status", async (c) => {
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
