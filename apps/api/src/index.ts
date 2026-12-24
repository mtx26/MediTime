import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createAuth } from "./auth.js";
import { config } from "./config.js";
import { db } from "./db/client.js";

serve({ fetch: createApp(db, createAuth(db)).fetch, port: config.port }, ({ port }) => {
  console.log(`MediTime API listening on port ${port}`);
});
