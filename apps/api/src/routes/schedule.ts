import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import type { Db } from "../db/client.js";
import { stockMovements } from "../db/schema.js";
import { addDays, isDue, tabletsDue, weekStart } from "../domain/schedule.js";
import { listMedicines } from "./medicines.js";

const timesOfDay = ["morning", "noon", "evening"] as const;

/** Intakes of the week containing `day`, in day then time-of-day order. */
export async function weekSchedule(db: Db, calendarId: string, day: string) {
  const monday = weekStart(day);
  const medicines = await listMedicines(db, calendarId);
  const intakes = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    for (const timeOfDay of timesOfDay) {
      for (const medicine of medicines) {
        const tabletCount = tabletsDue(medicine.schedules.filter((s) => s.timeOfDay === timeOfDay), date, 1);
        if (tabletCount > 0) intakes.push({ date, timeOfDay, medicineId: medicine.id, name: medicine.name, doseMg: medicine.doseMg, tabletCount });
      }
    }
  }
  return { weekStart: monday, intakes };
}

const missed = z.object({
  // Each missed day, optionally limited to some times of that day.
  intakes: z.array(z.object({ date: z.iso.date(), timesOfDay: z.array(z.enum(timesOfDay)).min(1).optional() })).min(1).max(62),
});

/** Tablets not taken on the given days: what goes back into the stock of each medicine. */
async function missedTablets(db: Db, calendarId: string, intakes: z.infer<typeof missed>["intakes"]) {
  const medicines = await listMedicines(db, calendarId);
  return medicines
    .filter((m) => m.boxCapacity > 0)
    .map((m) => {
      let tablets = 0;
      for (const { date, timesOfDay: times } of intakes) {
        tablets += tabletsDue(m.schedules.filter((s) => isDue(s, date)), date, 1, times);
      }
      return { id: m.id, name: m.name, stock: m.stock, tablets: Math.round(tablets * 100) / 100 };
    })
    .filter((m) => m.tablets > 0);
}

export const scheduleRoutes = new Hono<Env>()
  .get("/schedule", requireRole("viewer"), zValidator("query", z.object({ week: z.iso.date() })), async (c) =>
    c.json(await weekSchedule(c.get("db"), c.req.param("calendarId")!, c.req.valid("query").week)),
  )
  .post("/missed-intakes/preview", requireRole("viewer"), zValidator("json", missed), async (c) =>
    c.json(await missedTablets(c.get("db"), c.req.param("calendarId")!, c.req.valid("json").intakes)),
  )
  .post("/missed-intakes", requireRole("editor"), zValidator("json", missed), async (c) => {
    const back = await missedTablets(c.get("db"), c.req.param("calendarId")!, c.req.valid("json").intakes);
    if (back.length) {
      await c.get("db").insert(stockMovements).values(
        back.map((m) => ({ medicineId: m.id, delta: m.tablets, reason: "missed_intake" as const, createdBy: c.get("userId") })),
      );
    }
    return c.json(back.map((m) => ({ ...m, stock: Math.round((m.stock + m.tablets) * 100) / 100 })), 201);
  });
