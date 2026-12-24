import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db/client.js";

serve({ fetch: createApp(db).fetch, port: config.port }, ({ port }) => {
  console.log(`MediTime API listening on port ${port}`);
});
