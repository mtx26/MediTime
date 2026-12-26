import { zValidator } from "@hono/zod-validator";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../access.js";
import { sourcesFor } from "../catalog/sources.js";
import { config } from "../config.js";
import { medicineCatalog, pushDevices, timeOfDay, userSettings } from "../db/schema.js";
import { languages } from "../texts.js";

const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const settings = z.object({
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  smsEnabled: z.boolean(),
  // E.164, the format SMS providers expect.
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/).nullable(),
  timeZone: z.string().max(64).refine((zone) => { try { new Intl.DateTimeFormat("en", { timeZone: zone }); return true; } catch { return false; } }),
  notificationTime: hour,
  language: z.enum(languages),
  lowStockRepeat: z.enum(userSettings.lowStockRepeat.enumValues),
  pillboxDay: z.number().int().min(1).max(7).nullable(),
  // All five together: what is sent replaces what was kept.
  momentTimes: z.record(z.enum(timeOfDay.enumValues), hour),
  hideNames: z.boolean(),
  tourDone: z.boolean(),
});
const settingsFields = {
  emailEnabled: userSettings.emailEnabled, pushEnabled: userSettings.pushEnabled, smsEnabled: userSettings.smsEnabled,
  phone: userSettings.phone, notificationTime: userSettings.notificationTime, timeZone: userSettings.timeZone,
  language: userSettings.language, lowStockRepeat: userSettings.lowStockRepeat, pillboxDay: userSettings.pillboxDay,
  momentTimes: userSettings.momentTimes, hideNames: userSettings.hideNames, tourDone: userSettings.tourDone,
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
      // Left as it was when a phone does not send it.
      activityToken: z.string().regex(/^[0-9a-f]{32,400}$/i).optional(),
    })),
    async (c) => {
      const values = { ...c.req.valid("json"), userId: c.get("userId"), sessionId: c.get("sessionId") }, db = c.get("db");
      // The same iPhone under a former token would be told twice.
      if (values.activityToken) await db.update(pushDevices).set({ activityToken: null }).where(and(eq(pushDevices.activityToken, values.activityToken), ne(pushDevices.token, values.token)));
      await db.insert(pushDevices).values(values).onConflictDoUpdate({ target: pushDevices.token, set: values });
      return c.body(null, 204);
    },
  )
  .delete("/devices", zValidator("json", z.object({ token: z.string().min(10).max(4096) })), async (c) => {
    await c.get("db").delete(pushDevices)
      .where(and(eq(pushDevices.token, c.req.valid("json").token), eq(pushDevices.userId, c.get("userId"))));
    return c.body(null, 204);
  });

const catalogFields = {
  id: medicineCatalog.id, name: medicineCatalog.name, dose: medicineCatalog.dose, pharmaceuticalForm: medicineCatalog.pharmaceuticalForm,
  packaging: medicineCatalog.packaging, activeSubstance: medicineCatalog.activeSubstance, cnkCode: medicineCatalog.cnkCode,
  fmdCode: medicineCatalog.fmdCode, leafletUrlFr: medicineCatalog.leafletUrlFr, leafletUrlNl: medicineCatalog.leafletUrlNl, leafletUrlDe: medicineCatalog.leafletUrlDe,
};

/** Search of the reference list of medicines, by name or by a code read on the box. */
export const catalogRoutes = new Hono<Env>().get(
  "/",
  zValidator("query", z.object({ q: z.string().trim().min(2).max(100) })),
  async (c) => {
    const { q } = c.req.valid("query"), db = c.get("db");
    // `%` and `_` typed by the user are literal characters, not wildcards.
    const pattern = `${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    // The packs sold where the person lives come first, then the other lists as configured,
    // then what no list has replaced yet.
    const [settings] = await db.select({ timeZone: userSettings.timeZone }).from(userSettings).where(eq(userSettings.userId, c.get("userId")));
    const order = sourcesFor(settings?.timeZone, config.catalog.sources);
    const rank = order.length ? sql<number>`case ${medicineCatalog.source} ${sql.join(order.map((name, index) => sql`when ${name} then ${index}::int`), sql` `)} else ${order.length}::int end` : sql<number>`0`;
    // Inside a country, what is sold today comes before what no longer is; a list that does not tell stands between.
    const sold = sql<number>`case when ${medicineCatalog.marketed} then 0 when ${medicineCatalog.marketed} is null then 1 else 2 end`;
    // One product is sold in many packs that read the same (149 Belgian packs are a plain
    // `Dafalgan`): each is offered once, so that a page shows twenty different choices.
    const product = [sql`lower(${medicineCatalog.name})`, medicineCatalog.dose, medicineCatalog.pharmaceuticalForm, medicineCatalog.packaging];
    const found = db.selectDistinctOn(product, { ...catalogFields, rank: rank.as("rank"), sold: sold.as("sold") })
      .from(medicineCatalog)
      .where(or(sql`lower(${medicineCatalog.name}) like lower(${pattern})`, eq(medicineCatalog.cnkCode, q), eq(medicineCatalog.fmdCode, q)))
      // Of the packs alike, the one of the person's country, one still sold, and one whose box can be scanned.
      .orderBy(...product, rank, sold, sql`${medicineCatalog.fmdCode} is null`, medicineCatalog.id)
      .as("found");
    // Without regard to case: the French list writes its names differently from the Belgian one.
    return c.json(await db
      .select({
        id: found.id, name: found.name, dose: found.dose, pharmaceuticalForm: found.pharmaceuticalForm, packaging: found.packaging, activeSubstance: found.activeSubstance,
        cnkCode: found.cnkCode, fmdCode: found.fmdCode, leafletUrlFr: found.leafletUrlFr, leafletUrlNl: found.leafletUrlNl, leafletUrlDe: found.leafletUrlDe,
      })
      .from(found)
      .orderBy(found.rank, found.sold, sql`lower(${found.name})`, found.dose, found.pharmaceuticalForm, found.packaging, found.id).limit(20));
  },
);
