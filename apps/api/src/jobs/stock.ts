import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { calendarMembers, calendars, medicineSchedules, medicines, stockMovements, userSettings } from "../db/schema.js";
import { addDays, type Day, tabletsDue } from "../domain/schedule.js";

/** The calendar date it is at `at`, where the time zone says. */
export const dayIn = (timeZone: string, at: Date): Day => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/**
 * Calendars whose stock follows the days: the tablets of a day leave the stock once that day
 * is over where the owner lives, so the stock read during a day still holds that day's
 * tablets. Each calendar remembers the last day taken out: a run that comes late catches up,
 * and one that comes twice changes nothing.
 */
export async function decreaseDailyStock(db: Db, now: Date, defaultTimeZone: string) {
  const daily = await db
    .select({ id: calendars.id, timeZone: userSettings.timeZone })
    .from(calendars)
    .innerJoin(calendarMembers, and(eq(calendarMembers.calendarId, calendars.id), eq(calendarMembers.role, "owner")))
    .leftJoin(userSettings, eq(userSettings.userId, calendarMembers.userId))
    .where(and(eq(calendars.stockDecrement, "daily"), isNull(calendars.deletedAt)));
  let movements = 0;
  for (const { id, timeZone } of daily) {
    const zone = timeZone ?? defaultTimeZone;
    const yesterday = addDays(dayIn(zone, now), -1);
    movements += await db.transaction(async (tx) => {
      // Locked: two runs at once would take the same days out twice.
      const [calendar] = await tx.select({ through: calendars.stockDecreasedThrough, mode: calendars.stockDecrement }).from(calendars).where(eq(calendars.id, id)).for("update");
      if (!calendar || calendar.mode !== "daily") return 0;
      // The count starts with the day the calendar begins to follow the days: nothing before it.
      const through = calendar.through ?? yesterday;
      let written = 0;
      if (through < yesterday) {
        const tracked = await tx.select({ id: medicines.id, createdAt: medicines.createdAt }).from(medicines).where(and(eq(medicines.calendarId, id), isNull(medicines.deletedAt), gt(medicines.boxCapacity, 0)));
        for (const medicine of tracked) {
          const schedules = await tx.select().from(medicineSchedules).where(eq(medicineSchedules.medicineId, medicine.id));
          const added = dayIn(zone, medicine.createdAt);
          for (let day = addDays(through, 1); day <= yesterday; day = addDays(day, 1)) {
            // A medicine added during the days caught up was not taken before it existed.
            const due = day < added ? 0 : tabletsDue(schedules, day, 1);
            if (due > 0) {
              await tx.insert(stockMovements).values({ medicineId: medicine.id, delta: -due, reason: "daily_intake", intakeDate: day });
              written++;
            }
          }
        }
      }
      // `updatedAt` keeps telling when a person last changed the calendar.
      // Never backwards: an owner who travels west would have the same day taken out twice.
      if (calendar.through === null || calendar.through < yesterday) await tx.update(calendars).set({ stockDecreasedThrough: yesterday, updatedAt: calendars.updatedAt }).where(eq(calendars.id, id));
      return written;
    });
  }
  return movements;
}
