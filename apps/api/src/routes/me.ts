import { zValidator } from "@hono/zod-validator";
import { and, eq, ilike, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../access.js";
import { medicineCatalog, pushDevices, userSettings } from "../db/schema.js";
import { languages } from "../texts.js";

const settings = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  smsEnabled: z.boolean(),
  // E.164, the format SMS providers expect.
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/).nullable(),
  timeZone: z.string().max(64).refine((zone) => { try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; } }),
  notificationTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  language: z.enum(languages),
  lowStockRepeat: z.enum(userSettings.lowStockRepeat.enumValues),
  pillboxDay: z.number().int().min(1).max(7).nullable(),
  tourDone: z.boolean(),
});
const settingsFields = {
  emailEnabled: userSettings.emailEnabled, pushEnabled: userSettings.pushEnabled, smsEnabled: userSettings.smsEnabled,
  phone: userSettings.phone, notificationTime: userSettings.notificationTime, timeZone: userSettings.timeZone,
  language: userSettings.language, lowStockRepeat: userSettings.lowStockRepeat, pillboxDay: userSettings.pillboxDay,
  tourDone: userSettings.tourDone,
};

/** What belongs to the signed-in user alone. */
export const meRoutes = new Hono<Env>()
  // The row is created on first use, so an account never lacks settings.
  .get("/settings", async (c) => {
    const [row] = await c.get("db").insert(userSettings).values({ userId: c.get("userId") })
      .onConflictDoUpdate({ target: userSettings.userId, set: { userId: c.get("userId") } }).returning(settingsFields);
    return c.json(row);
  })
  .patch("/settings", zValidator("json", settings.partial().refine((v) => Object.keys(v).length > 0)), async (c) => {
    const values = c.req.valid("json");
    const [row] = await c.get("db").insert(userSettings).values({ userId: c.get("userId"), ...values })
      .onConflictDoUpdate({ target: userSettings.userId, set: values }).returning(settingsFields);
    return c.json(row);
  })
  // Names only: a token lets its holder send notifications to the device.
  .get("/devices", async (c) => c.json(await c.get("db")
    .select({ name: pushDevices.deviceName, platform: pushDevices.platform })
    .from(pushDevices).where(eq(pushDevices.userId, c.get("userId"))).orderBy(pushDevices.createdAt)))
  // A device token belongs to whoever is signed in on that device now, for as long as that sign-in lasts.
  .put(
    "/devices",
    zValidator("json", z.object({
      token: z.string().min(10).max(4096), provider: z.enum(pushDevices.provider.enumValues),
      platform: z.enum(pushDevices.platform.enumValues).nullable().default(null),
      projectId: z.string().max(200).nullable().default(null), deviceName: z.string().max(200).nullable().default(null),
    })),
    async (c) => {
      const values = { ...c.req.valid("json"), userId: c.get("userId"), sessionId: c.get("sessionId") };
      await c.get("db").insert(pushDevices).values(values).onConflictDoUpdate({ target: pushDevices.token, set: values });
      return c.body(null, 204);
    },
  )
  .delete("/devices", zValidator("json", z.object({ token: z.string().min(10).max(4096) })), async (c) => {
    await c.get("db").delete(pushDevices)
      .where(and(eq(pushDevices.token, c.req.valid("json").token), eq(pushDevices.userId, c.get("userId"))));
    return c.body(null, 204);
  });

/** Search of the reference list of medicines, by name or by a code read on the box. */
export const catalogRoutes = new Hono<Env>().get(
  "/",
  zValidator("query", z.object({ q: z.string().trim().min(2).max(100) })),
  async (c) => {
    const { q } = c.req.valid("query");
    // `%` and `_` typed by the user are literal characters, not wildcards.
    const pattern = `${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    return c.json(await c.get("db")
      .select({
        id: medicineCatalog.id, name: medicineCatalog.name, dose: medicineCatalog.dose, pharmaceuticalForm: medicineCatalog.pharmaceuticalForm,
        packaging: medicineCatalog.packaging, activeSubstance: medicineCatalog.activeSubstance, cnkCode: medicineCatalog.cnkCode,
        fmdCode: medicineCatalog.fmdCode, leafletUrlFr: medicineCatalog.leafletUrlFr, leafletUrlNl: medicineCatalog.leafletUrlNl, leafletUrlDe: medicineCatalog.leafletUrlDe,
      })
      .from(medicineCatalog)
      .where(or(ilike(medicineCatalog.name, pattern), eq(medicineCatalog.cnkCode, q), eq(medicineCatalog.fmdCode, q)))
      .orderBy(medicineCatalog.name)
      .limit(20));
  },
);
