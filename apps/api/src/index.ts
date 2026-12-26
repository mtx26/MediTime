import Anthropic from "@anthropic-ai/sdk";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createAuth } from "./auth.js";
import { config } from "./config.js";
import { db } from "./db/client.js";

const ai = {
  client: config.anthropicApiKey ? new Anthropic({ apiKey: config.anthropicApiKey }).beta.messages : null,
  model: config.anthropicModel,
  perHour: config.aiAnalysesPerHour,
  perAccountPerDay: config.aiAnalysesPerAccountPerDay,
  perDay: config.aiAnalysesPerDay,
};

serve({ fetch: createApp(db, createAuth(db), ai).fetch, port: config.port }, ({ port }) => {
  console.log(`MediTime API listening on port ${port}`);
});
