import { zValidator } from "@hono/zod-validator";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import type { Db } from "../db/client.js";
import { calendarLinks, calendars, pillboxFills } from "../db/schema.js";
import { reorderDates, reorderFeed } from "../domain/forecast.js";
import { weekStart } from "../domain/schedule.js";
import { amountIn, textsIn, toLanguage } from "../texts.js";
import { listMedicines } from "./medicines.js";
import { weekSchedule } from "./schedule.js";

const future = z.iso.datetime().refine((v) => new Date(v) > new Date(), "expiresAt in the past");
const linkParam = z.object({ linkId: z.uuid() });
const today = () => new Date().toISOString().slice(0, 10);

/** The tracked medicines of a calendar with the days to buy them again. */
async function reorders(db: Db, calendar: { id: string; stockDecrement: "daily" | "pillbox" }) {
  const [prepared] = calendar.stockDecrement === "daily" ? [] : await db.select({ id: pillboxFills.id }).from(pillboxFills)
    .where(and(eq(pillboxFills.calendarId, calendar.id), eq(pillboxFills.weekStart, weekStart(today())), isNull(pillboxFills.restoredAt)));
  return (await listMedicines(db, calendar.id))
    .filter((m) => m.boxCapacity > 0)
    .map((m) => ({ ...m, forecast: reorderDates(m, today(), calendar.stockDecrement, { prepared: !!prepared }) }));
}

const isAdmin = (role: string) => role === "admin" || role === "owner";

const editable = (calendarId: string, linkId: string, role: string, userId: string) => and(
  eq(calendarLinks.id, linkId), eq(calendarLinks.calendarId, calendarId), isAdmin(role) ? undefined : eq(calendarLinks.createdBy, userId),
);

/**
 * Links of a calendar. A share link opens the calendar to anyone holding it, so only
 * admins create one; an ICS feed is personal, any member creates their own.
 */
export const linkRoutes = new Hono<Env>()
  // Admins see every link so they can revoke it, but a token is a credential: it is
  // only ever shown to the person who created the link.
  .get("/", requireRole("viewer"), async (c) => {
    const userId = c.get("userId");
    const rows = await c.get("db").select().from(calendarLinks).where(and(
      eq(calendarLinks.calendarId, c.req.param("calendarId")!),
      isAdmin(c.get("role")) ? undefined : eq(calendarLinks.createdBy, userId),
    )).orderBy(calendarLinks.createdAt);
    return c.json(rows.map((link) => ({ ...link, token: link.createdBy === userId ? link.token : null })));
  })
  .post(
    "/",
    requireRole("viewer"),
    zValidator("json", z.object({ kind: z.enum(calendarLinks.kind.enumValues), expiresAt: future.optional() })),
    async (c) => {
      const { kind, expiresAt } = c.req.valid("json");
      if (kind === "share" && !isAdmin(c.get("role"))) throw new HTTPException(403, { message: "forbidden" });
      const [created] = await c.get("db").insert(calendarLinks)
        .values({ calendarId: c.req.param("calendarId")!, kind, createdBy: c.get("userId"), expiresAt: expiresAt ? new Date(expiresAt) : null })
        .returning();
      return c.json(created, 201);
    },
  )
  /** What the agenda feed shows: when each medicine should be bought again. */
  .get("/feed", requireRole("viewer"), async (c) => {
    const [calendar] = await c.get("db").select().from(calendars).where(eq(calendars.id, c.req.param("calendarId")!));
    const medicines = await reorders(c.get("db"), calendar);
    return c.json(medicines
      .flatMap(({ id, name, doseMg, forecast }) => forecast.map(({ date }) => ({ medicineId: id, name, doseMg, date })))
      .sort((a, b) => a.date.localeCompare(b.date)));
  })
  .patch("/:linkId", requireRole("viewer"), zValidator("param", linkParam), zValidator("json", z.object({ expiresAt: future.nullable() })), async (c) => {
    const { expiresAt } = c.req.valid("json");
    const changed = await c.get("db").update(calendarLinks).set({ expiresAt: expiresAt ? new Date(expiresAt) : null })
      .where(editable(c.req.param("calendarId")!, c.req.valid("param").linkId, c.get("role"), c.get("userId"))).returning({ id: calendarLinks.id });
    if (!changed.length) throw new HTTPException(404, { message: "not_found" });
    return c.body(null, 204);
  })
  .delete("/:linkId", requireRole("viewer"), zValidator("param", linkParam), async (c) => {
    const deleted = await c.get("db").delete(calendarLinks)
      .where(editable(c.req.param("calendarId")!, c.req.valid("param").linkId, c.get("role"), c.get("userId"))).returning({ id: calendarLinks.id });
    if (!deleted.length) throw new HTTPException(404, { message: "not_found" });
    return c.body(null, 204);
  });

/** Resolves a public token to a live calendar, recording the access; 404 for anything else. */
async function calendarOf(db: Db, kind: "share" | "ics", token: string, userAgent?: string) {
  const [found] = await db
    .update(calendarLinks)
    .set({ lastAccessedAt: new Date(), lastUserAgent: userAgent?.slice(0, 300) ?? null })
    .from(calendars)
    .where(and(
      eq(calendarLinks.token, token), eq(calendarLinks.kind, kind), eq(calendars.id, calendarLinks.calendarId),
      isNull(calendars.deletedAt), or(isNull(calendarLinks.expiresAt), gt(calendarLinks.expiresAt, sql`now()`)),
    ))
    .returning({ id: calendars.id, name: calendars.name, stockDecrement: calendars.stockDecrement });
  if (!found) throw new HTTPException(404, { message: "not_found" });
  return found;
}

/** Routes reachable without an account: the token in the URL is the only credential. */
export const publicRoutes = (db: Db) =>
  new Hono()
    // Read-only view of a shared calendar: its week and its medicines, without stock history.
    .get("/share/:token", zValidator("query", z.object({ week: z.iso.date().optional() })), async (c) => {
      const calendar = await calendarOf(db, "share", c.req.param("token"), c.req.header("user-agent"));
      const medicines = await listMedicines(db, calendar.id);
      return c.json({
        name: calendar.name,
        ...(await weekSchedule(db, calendar.id, c.req.valid("query").week ?? today())),
        medicines: medicines.map(({ id, name, doseMg, schedules }) => ({ id, name, doseMg, schedules })),
      });
    })
    // `/ics/fr/<token>.ics`. In the path, as some agendas drop the query of an address.
    .get("/ics/:file{.+\\.ics}", async (c) => {
      const [token, language] = c.req.param("file").slice(0, -4).split("/").reverse();
      const calendar = await calendarOf(db, "ics", token, c.req.header("user-agent"));
      return c.body(reorderFeed(calendar, await reorders(db, calendar), new Date(), textsIn(toLanguage(language)), (count, form) => amountIn(toLanguage(language), count, form)), 200, {
        "Content-Type": "text/calendar; charset=utf-8",
        // The URL is a secret: it must not be stored by shared caches.
        "Cache-Control": "private, max-age=3600",
      });
    });
