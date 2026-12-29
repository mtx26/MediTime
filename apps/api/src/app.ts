import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { type Env, requireUser } from "./access.js";
import type { Auth } from "./auth.js";
import { config } from "./config.js";
import type { Db } from "./db/client.js";
import { sendEmail as defaultSendEmail, type SendEmail } from "./email.js";
import { sendPush as defaultSendPush, type SendPush } from "./push.js";
import { calendarRoutes } from "./routes/calendars.js";
import { documentRoutes } from "./routes/documents.js";
import { publicRoutes } from "./routes/links.js";
import { limiter } from "./limiter.js";
import { catalogRoutes, meRoutes } from "./routes/me.js";
import { invitationRoutes } from "./routes/members.js";
import { notificationRoutes } from "./routes/notifications.js";
import { avatarRoutes, avatarsIn, photoRoutes } from "./routes/photo.js";

const noAi = { client: null, model: "", perHour: 0, perAccountPerDay: 0, perDay: 0 };

export function createApp(db: Db, auth: Auth, ai: Parameters<typeof documentRoutes>[0] = noAi, sendEmail: SendEmail = defaultSendEmail, sendPush: SendPush = defaultSendPush) {
  const avatars = avatarsIn(config.uploadDir);
  const mayAsk = limiter(config.requestsPerMinute, 60_000);
  const api = new Hono<Env>()
    .use(async (c, next) => {
      c.set("db", db);
      c.set("sendEmail", sendEmail);
      c.set("sendPush", sendPush);
      await next();
    })
    // Checked while the body is read, before anything parses it: large bodies are only
    // accepted where a file is expected.
    .use(async (c, next) => {
      const maxSize = c.req.path === "/api/documents/analyze" ? 7_200_000 : c.req.path === "/api/me/photo" ? 3_000_000 : 100_000;
      return bodyLimit({ maxSize, onError: () => { throw new HTTPException(413, { message: "body_too_large" }); } })(c, next);
    })
    .use(requireUser(auth))
    .use(async (c, next) => {
      if (!mayAsk(c.get("userId"))) throw new HTTPException(429, { message: "too_many_requests" });
      await next();
    })
    .route("/calendars", calendarRoutes)
    .route("/invitations", invitationRoutes)
    .route("/notifications", notificationRoutes)
    .route("/me", meRoutes)
    .route("/catalog", catalogRoutes)
    .route("/documents", documentRoutes(ai))
    .route("/me/photo", photoRoutes(avatars, config.authUrl));

  return new Hono()
    .use("/api/*", cors({ origin: config.trustedOrigins, credentials: true }))
    .use("/api/auth/*", bodyLimit({ maxSize: 100_000, onError: () => { throw new HTTPException(413, { message: "body_too_large" }); } }))
    // The picture is only changed through the photo route, which stores the file here: an
    // arbitrary address would let one member track when others open the calendar.
    .post("/api/auth/update-user", async (c, next) => {
      const body: unknown = await c.req.raw.clone().json().catch(() => null);
      if (body && typeof body === "object" && "image" in body) throw new HTTPException(400, { message: "image_not_editable" });
      await next();
    })
    .on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw))
    // The sign-in page only shows the providers this deployment has set up.
    .get("/api/public/sign-in-providers", (c) => c.json([...(config.apple ? ["apple"] : []), ...Object.keys(config.socialProviders)]))
    // Read by the mobile application each time it opens, before signing in.
    .get("/api/public/mobile", (c) => c.json(config.mobile))
    // Before the session guard: these routes are opened by a token, not by an account.
    .route("/api/public/avatars", avatarRoutes(avatars))
    .route("/api/public", publicRoutes(db))
    .route("/api", api)
    .get("/status", async (c) => {
      try {
        await db.execute(sql`select 1`);
        return c.json({ status: "ok" });
      } catch {
        // The orchestrator needs a failing status code to stop routing traffic here.
        return c.json({ status: "database_unreachable" }, 503);
      }
    })
    .onError((error, c) => {
      if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
      console.error(error);
      return c.json({ error: "internal_error" }, 500);
    });
}

// The clients derive their typed API client from this type.
export type App = ReturnType<typeof createApp>;
