import { zValidator } from "@hono/zod-validator";
import { and, between, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import type { Db } from "../db/client.js";
import { calendars, medicines, pillboxFills, stockMovements } from "../db/schema.js";
import { addDays, tabletsDue, weekStart } from "../domain/schedule.js";
import { listMedicines } from "./medicines.js";
import { timesOfDay } from "./schedule.js";

const today = () => new Date().toISOString().slice(0, 10);
const range = z.object({ from: z.iso.date(), to: z.iso.date() });
const inOrder = (r: z.infer<typeof range>) => r.from <= r.to && addDays(r.from, 92) > r.to;
const intakes = range.extend({
  medicineId: z.uuid(),
  /** All of them when left out. */
  timeOfDay: z.enum(timesOfDay).optional(),
}).refine(inOrder);
type Intakes = z.infer<typeof intakes>;

const recorded = (calendarId: string, from: string, to: string) => and(
  eq(medicines.calendarId, calendarId), eq(stockMovements.reason, "missed_intake"), between(stockMovements.intakeDate, from, to),
);
const missedIn = (db: Db, calendarId: string, from: string, to: string) => db
  .select({ medicineId: stockMovements.medicineId, date: stockMovements.intakeDate, timeOfDay: stockMovements.timeOfDay, tabletCount: stockMovements.delta })
  .from(stockMovements).innerJoin(medicines, eq(medicines.id, stockMovements.medicineId))
  .where(recorded(calendarId, from, to))
  .orderBy(stockMovements.intakeDate);

/** What not taking these intakes gives back, leaving out those already reported or that never left the stock. */
async function givenBack(db: Db, calendarId: string, { medicineId, from, to, timeOfDay }: Intakes) {
  const [medicine] = await listMedicines(db, calendarId, { id: medicineId });
  if (!medicine) throw new HTTPException(404, { message: "not_found" });
  const [calendar] = await db.select({ stockDecrement: calendars.stockDecrement }).from(calendars).where(eq(calendars.id, calendarId));
  const already = new Set((await missedIn(db, calendarId, from, to)).filter((m) => m.medicineId === medicineId).map((m) => `${m.date} ${m.timeOfDay}`));
  // In pillbox mode, tablets leave the stock when the week is prepared, for the medicines known then.
  const prepared = calendar.stockDecrement === "daily" ? null : new Set((await db
    .select({ weekStart: pillboxFills.weekStart })
    .from(pillboxFills).innerJoin(stockMovements, eq(stockMovements.pillboxFillId, pillboxFills.id))
    .where(and(eq(pillboxFills.calendarId, calendarId), isNull(pillboxFills.restoredAt), eq(stockMovements.medicineId, medicineId), eq(stockMovements.reason, "pillbox_fill"))))
    .map((fill) => fill.weekStart));
  const found: { date: string; timeOfDay: (typeof timesOfDay)[number]; tabletCount: number }[] = [];
  if (medicine.boxCapacity > 0) {
    for (let date = from; date <= to; date = addDays(date, 1)) {
      if (prepared && !prepared.has(weekStart(date))) continue;
      for (const time of timeOfDay ? [timeOfDay] : timesOfDay) {
        const tabletCount = tabletsDue(medicine.schedules, date, 1, [time]);
        if (tabletCount > 0 && !already.has(`${date} ${time}`)) found.push({ date, timeOfDay: time, tabletCount });
      }
    }
  }
  return { stock: medicine.stock, tablets: Math.round(found.reduce((sum, i) => sum + i.tabletCount * 100, 0)) / 100, intakes: found };
}

/** Intakes that were not taken: their tablets go back into the stock, once, and can be taken out again. */
export const missedRoutes = new Hono<Env>()
  .get("/", requireRole("viewer"), zValidator("query", range.refine(inOrder)), async (c) => {
    const { from, to } = c.req.valid("query");
    return c.json(await missedIn(c.get("db"), c.req.param("calendarId")!, from, to));
  })
  .post("/preview", requireRole("viewer"), zValidator("json", intakes), async (c) =>
    c.json(await givenBack(c.get("db"), c.req.param("calendarId")!, c.req.valid("json"))),
  )
  .post("/", requireRole("editor"), zValidator("json", intakes), async (c) => {
    const asked = c.req.valid("json");
    // One day of margin: the day may already have changed where the person is.
    if (asked.to > addDays(today(), 1)) throw new HTTPException(400, { message: "day_in_future" });
    const back = await givenBack(c.get("db"), c.req.param("calendarId")!, asked);
    if (back.intakes.length) {
      await c.get("db").insert(stockMovements).values(back.intakes.map(({ date, timeOfDay, tabletCount }) => ({
        medicineId: asked.medicineId, delta: tabletCount, reason: "missed_intake" as const, intakeDate: date, timeOfDay, createdBy: c.get("userId"),
      }))).onConflictDoNothing();
    }
    return c.json(back, 201);
  })
  // Reported by mistake: the record is removed, and the stock with it.
  .delete("/", requireRole("editor"), zValidator("json", intakes), async (c) => {
    const { medicineId, from, to, timeOfDay } = c.req.valid("json");
    const db = c.get("db");
    const own = db.select({ id: stockMovements.id }).from(stockMovements).innerJoin(medicines, eq(medicines.id, stockMovements.medicineId))
      .where(and(recorded(c.req.param("calendarId")!, from, to), eq(stockMovements.medicineId, medicineId), timeOfDay ? eq(stockMovements.timeOfDay, timeOfDay) : undefined));
    await db.delete(stockMovements).where(sql`${stockMovements.id} in ${own}`);
    return c.body(null, 204);
  });
