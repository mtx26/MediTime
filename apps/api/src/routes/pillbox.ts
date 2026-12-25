import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import { accountName } from "../db/account-name.js";
import { user } from "../db/auth-schema.js";
import type { Db } from "../db/client.js";
import { calendarMembers, calendars, notifications, pillboxFills, stockMovements } from "../db/schema.js";
import { notify } from "../notify.js";
import { tabletsDue, weekStart } from "../domain/schedule.js";
import { listMedicines } from "./medicines.js";

const week = z.object({ week: z.iso.date() });

/** What each stock-tracked medicine needs for the week starting on `monday`, in the unit of its form. */
async function weekNeeds(db: Parameters<typeof listMedicines>[0], calendarId: string, monday: string) {
  const medicines = await listMedicines(db, calendarId);
  return medicines
    .filter((m) => m.boxCapacity > 0)
    .map((m) => ({ id: m.id, name: m.name, form: m.form, inPillbox: m.inPillbox, stock: m.stock, tablets: tabletsDue(m.schedules, monday, 7) }))
    .filter((m) => m.tablets > 0);
}

const activeFill = (db: Db, calendarId: string, monday: string) =>
  db
    .select({ id: pillboxFills.id, preparedBy: pillboxFills.preparedBy, preparedByName: accountName, preparedAt: pillboxFills.preparedAt })
    .from(pillboxFills).leftJoin(user, eq(user.id, pillboxFills.preparedBy))
    .where(and(eq(pillboxFills.calendarId, calendarId), eq(pillboxFills.weekStart, monday), isNull(pillboxFills.restoredAt)))
    .then((rows) => rows[0] ?? null);

export const pillboxRoutes = new Hono<Env>()
  // What preparing the pillbox of a week takes, and whether it was already prepared.
  .get("/", requireRole("viewer"), zValidator("query", week), async (c) => {
    const calendarId = c.req.param("calendarId")!;
    const monday = weekStart(c.req.valid("query").week);
    return c.json({
      weekStart: monday,
      fill: await activeFill(c.get("db"), calendarId, monday),
      medicines: await weekNeeds(c.get("db"), calendarId, monday),
    });
  })
  // Pillboxes in use, the most recent week first: a year of them.
  .get("/history", requireRole("viewer"), async (c) =>
    c.json(await c.get("db")
      .select({
        id: pillboxFills.id, weekStart: pillboxFills.weekStart, preparedByName: accountName, preparedAt: pillboxFills.preparedAt,
        // Tablets only: a week's millilitres and puffs cannot be added to them.
        tablets: sql<number>`coalesce((select -sum(m.delta) from stock_movements m join medicines d on d.id = m.medicine_id where m.pillbox_fill_id = "pillbox_fills"."id" and m.reason = 'pillbox_fill' and d.form = 'tablet'), 0)::float`,
      })
      .from(pillboxFills).leftJoin(user, eq(user.id, pillboxFills.preparedBy))
      .where(and(eq(pillboxFills.calendarId, c.req.param("calendarId")!), isNull(pillboxFills.restoredAt)))
      .orderBy(desc(pillboxFills.weekStart))
      .limit(52)),
  )
  .post("/", requireRole("editor"), zValidator("json", week), async (c) => {
    const calendarId = c.req.param("calendarId")!;
    const monday = weekStart(c.req.valid("json").week);
    const db = c.get("db");
    const [calendar] = await db.select().from(calendars).where(eq(calendars.id, calendarId));
    if (calendar.stockDecrement !== "pillbox") throw new HTTPException(409, { message: "not_pillbox_mode" });
    try {
      const fill = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(pillboxFills)
          .values({ calendarId, weekStart: monday, preparedBy: c.get("userId") })
          .returning({ id: pillboxFills.id, preparedBy: pillboxFills.preparedBy, preparedAt: pillboxFills.preparedAt });
        const needs = await weekNeeds(tx, calendarId, monday);
        if (needs.length) {
          await tx.insert(stockMovements).values(needs.map((m) => ({
            medicineId: m.id, delta: -m.tablets, reason: "pillbox_fill" as const, pillboxFillId: created.id, createdBy: c.get("userId"),
          })));
        }
        const others = await tx.select({ userId: calendarMembers.userId }).from(calendarMembers).where(and(
          eq(calendarMembers.calendarId, calendarId), isNotNull(calendarMembers.acceptedAt), eq(calendarMembers.notificationsEnabled, true), ne(calendarMembers.userId, c.get("userId")),
        ));
        for (const { userId } of others) await notify(tx, { userId: userId!, type: "pillbox_filled", calendarId, actorId: c.get("userId"), data: { fillId: created.id, weekStart: monday } });
        return created;
      });
      return c.json({ weekStart: monday, fill }, 201);
    } catch (error) {
      // Unique violation on the active pillbox of that week.
      if ((error as { cause?: { code?: string } }).cause?.code === "23505") throw new HTTPException(409, { message: "already_filled" });
      throw error;
    }
  })
  // Gives back exactly what the pillbox took, whatever happened to the schedules since.
  .post("/:fillId/restore", requireRole("editor"), zValidator("param", z.object({ fillId: z.uuid() })), async (c) => {
    const calendarId = c.req.param("calendarId")!;
    const { fillId } = c.req.valid("param");
    await c.get("db").transaction(async (tx) => {
      const [fill] = await tx
        .update(pillboxFills)
        .set({ restoredAt: new Date() })
        .where(and(eq(pillboxFills.id, fillId), eq(pillboxFills.calendarId, calendarId), isNull(pillboxFills.restoredAt)))
        .returning({ id: pillboxFills.id, weekStart: pillboxFills.weekStart });
      if (!fill) throw new HTTPException(404, { message: "not_found" });
      await tx.execute(sql`
        insert into stock_movements (medicine_id, delta, reason, pillbox_fill_id, created_by)
        select medicine_id, -delta, 'pillbox_restore', pillbox_fill_id, ${c.get("userId")}
        from stock_movements where pillbox_fill_id = ${fillId} and reason = 'pillbox_fill'`);
      // Telling others that it is filled would now be wrong.
      await tx.delete(notifications).where(and(eq(notifications.type, "pillbox_filled"), sql`${notifications.data} ->> 'fillId' = ${fillId}`));
      // Intakes missed that week are part of what comes back: they must not count twice.
      await tx.execute(sql`
        delete from stock_movements m using medicines d
        where d.id = m.medicine_id and d.calendar_id = ${calendarId} and m.reason = 'missed_intake'
          and m.intake_date between ${fill.weekStart}::date and ${fill.weekStart}::date + 6`);
    });
    return c.body(null, 204);
  });
