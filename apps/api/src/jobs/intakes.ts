import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import type { StartActivity } from "../apns.js";
import { session } from "../db/auth-schema.js";
import type { Db } from "../db/client.js";
import { calendarMembers, calendars, medicineSchedules, medicines, pushDevices, userSettings } from "../db/schema.js";
import { type Day, isDue, timesOfDay } from "../domain/schedule.js";
import { doseIn, type Language, momentIn, toLanguage } from "../texts.js";
import { dayIn } from "./stock.js";

type Options = { timeZone: string; language: Language; start: StartActivity };
/** Past this, a moment is over: a server that was stopped does not tell the morning at noon. */
const lateMinutes = 30;

/** Minutes since midnight, where the time zone says. */
function minutesIn(timeZone: string, at: Date) {
  const [hours, minutes] = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at).split(":").map(Number);
  return hours * 60 + minutes;
}

/** What a calendar asks to take at this moment, one line for each medicine. */
async function linesOf(db: Db, calendarId: string, moment: (typeof timesOfDay)[number], day: Day, language: Language) {
  const rows = await db.select({ id: medicines.id, name: medicines.name, form: medicines.form, schedule: medicineSchedules })
    .from(medicineSchedules).innerJoin(medicines, eq(medicines.id, medicineSchedules.medicineId))
    .where(and(eq(medicines.calendarId, calendarId), isNull(medicines.deletedAt), eq(medicineSchedules.timeOfDay, moment)))
    .orderBy(medicines.name);
  const due = rows.filter(({ schedule }) => isDue(schedule, day));
  return [...new Set(due.map(({ id }) => id))].map((id) => {
    const own = due.filter((row) => row.id === id);
    // Hundredths, as stored: adding decimals would drift.
    const count = own.reduce((sum, { schedule }) => sum + Math.round(schedule.tabletCount * 100), 0) / 100;
    return { name: own[0].name, quantity: doseIn(language, count, own[0].form) };
  });
}

/**
 * Shows on iPhones what to take, at the hour each person set for each moment of the day. Only for
 * calendars whose stock follows the days: with a pillbox, everything is already in its boxes.
 * Each phone remembers until when it was told: nothing is told twice, even if a pass fails.
 */
export async function showIntakes(db: Db, now: Date, options: Options) {
  const phones = await db.select({
    token: pushDevices.token, activityToken: pushDevices.activityToken, shownThrough: pushDevices.activityShownThrough, userId: pushDevices.userId,
    times: userSettings.momentTimes, timeZone: userSettings.timeZone, language: userSettings.language, hideNames: userSettings.hideNames,
  })
    .from(pushDevices).innerJoin(session, eq(session.id, pushDevices.sessionId)).innerJoin(userSettings, eq(userSettings.userId, pushDevices.userId))
    .where(and(isNotNull(pushDevices.activityToken), gt(session.expiresAt, now), eq(userSettings.pushEnabled, true)));
  let shown = 0, failed = 0;
  for (const phone of phones) {
    const zone = phone.timeZone ?? options.timeZone, language = phone.language ? toLanguage(phone.language) : options.language;
    const day = dayIn(zone, now), minutes = minutesIn(zone, now);
    const due = timesOfDay.filter((moment) => {
      const [hour, minute] = phone.times[moment].split(":").map(Number);
      const since = minutes - (hour * 60 + minute);
      return since >= 0 && since < lateMinutes && Math.floor(now.getTime() / 60_000) - since > Math.floor(phone.shownThrough.getTime() / 60_000);
    });
    if (due.length === 0) continue;
    // Written down first: a phone told at every pass would be worse than one told nothing.
    await db.update(pushDevices).set({ activityShownThrough: now }).where(eq(pushDevices.token, phone.token));
    const followed = await db.select({ id: calendars.id, name: calendars.name })
      .from(calendarMembers).innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
      .where(and(
        eq(calendarMembers.userId, phone.userId), isNotNull(calendarMembers.acceptedAt), eq(calendarMembers.notificationsEnabled, true),
        eq(calendars.stockDecrement, "daily"), isNull(calendars.deletedAt),
      ));
    for (const calendar of followed) for (const moment of due) {
      const lines = await linesOf(db, calendar.id, moment, day, language);
      if (lines.length === 0) continue;
      const count = String(lines.length), { title, medicines: anonymous } = momentIn(language, moment);
      try {
        const gone = await options.start([phone.activityToken!], {
          id: moment, title, calendar: calendar.name, time: phone.times[moment], count, lines: phone.hideNames ? [{ name: anonymous, quantity: count }] : lines,
        });
        if (gone.length > 0) await db.update(pushDevices).set({ activityToken: null }).where(inArray(pushDevices.activityToken, gone));
        else shown++;
      } catch (error) {
        // One phone that cannot be reached must not keep the others from being told.
        console.error("[jobs] intakes:", error instanceof Error ? error.message : error);
        failed++;
      }
    }
  }
  return { shown, failed };
}
