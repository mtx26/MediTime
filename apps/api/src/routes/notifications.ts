import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../access.js";
import { notifications } from "../db/schema.js";

const param = z.object({ notificationId: z.uuid() });

/** Notifications of the signed-in user only: every query is bound to their id. */
export const notificationRoutes = new Hono<Env>()
  .get("/", async (c) =>
    c.json(await c.get("db")
      // Names come from the copy kept in `data`, never from the live calendar.
      .select({ id: notifications.id, type: notifications.type, data: notifications.data, readAt: notifications.readAt, createdAt: notifications.createdAt, calendarId: notifications.calendarId, medicineId: notifications.medicineId })
      .from(notifications)
      .where(eq(notifications.userId, c.get("userId")))
      .orderBy(desc(notifications.createdAt))
      .limit(100)),
  )
  .post("/read", async (c) => {
    await c.get("db").update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.userId, c.get("userId")), isNull(notifications.readAt)));
    return c.body(null, 204);
  })
  .post("/:notificationId/read", zValidator("param", param), async (c) => {
    await c.get("db").update(notifications).set({ readAt: new Date() })
      .where(and(eq(notifications.id, c.req.valid("param").notificationId), eq(notifications.userId, c.get("userId")), isNull(notifications.readAt)));
    return c.body(null, 204);
  })
  .delete("/:notificationId", zValidator("param", param), async (c) => {
    await c.get("db").delete(notifications)
      .where(and(eq(notifications.id, c.req.valid("param").notificationId), eq(notifications.userId, c.get("userId"))));
    return c.body(null, 204);
  });
