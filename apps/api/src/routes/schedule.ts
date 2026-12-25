import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { type Env, requireRole } from "../access.js";
import type { Db } from "../db/client.js";
import { addDays, tabletsDue, timesOfDay, weekStart } from "../domain/schedule.js";
import { listMedicines } from "./medicines.js";

export { timesOfDay };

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
        if (tabletCount > 0) intakes.push({ date, timeOfDay, medicineId: medicine.id, name: medicine.name, form: medicine.form, inPillbox: medicine.inPillbox, doseMg: medicine.doseMg, tabletCount });
      }
    }
  }
  return { weekStart: monday, intakes };
}

export const scheduleRoutes = new Hono<Env>()
  .get("/schedule", requireRole("viewer"), zValidator("query", z.object({ week: z.iso.date() })), async (c) =>
    c.json(await weekSchedule(c.get("db"), c.req.param("calendarId")!, c.req.valid("query").week)),
  );
