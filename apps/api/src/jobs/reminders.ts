import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { user } from "../db/auth-schema.js";
import type { Db } from "../db/client.js";
import { calendarMembers, calendars, medicineSchedules, medicines, pillboxFills, reminders, userSettings } from "../db/schema.js";
import { addDays, type Day, type Schedule, tabletsDue, weekStart } from "../domain/schedule.js";
import { reminderEmail, type SendEmail } from "../email.js";
import { type Push, pushTo, type SendPush } from "../push.js";
import { amountIn, type Language, textsIn, toLanguage } from "../texts.js";
import { dayIn } from "./stock.js";

type Options = { timeZone: string; language: Language; webUrl: string; sendEmail: SendEmail; sendPush: SendPush };
type Medicine = { id: string; name: string; form: string; doseMg: number | null; stock: number; boxCapacity: number; stockAlertThreshold: number; schedules: Schedule[] };
/** What to tell, and what to remember once it is told. */
type Reminder = { push: Push; /** Told by e-mail, when it says more than a phone may show. */ email?: Push; calendarId: string; medicineIds: (string | null)[]; week: Day | null };

const timeIn = (timeZone: string, at: Date) => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(at);
const daysBetween = (from: Day, to: Day) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
/** 1 is Monday, 7 is Sunday. */
const weekDay = (day: Day) => ((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Time to buy again: at or under the threshold, with intakes still to come that the stock does not cover. */
export function isLow(medicine: Medicine, today: Day) {
  if (medicine.boxCapacity <= 0 || medicine.stock > medicine.stockAlertThreshold) return false;
  const ends = medicine.schedules.map((schedule) => schedule.endDate);
  const last = ends.every((end) => end !== null) ? ends.sort().at(-1) : null;
  // Never further than a year, whatever end date someone typed: a treatment without an end,
  // or one that ends later, is not covered by a stock under its threshold anyway.
  const days = last ? daysBetween(today, last) + 1 : Infinity;
  const need = tabletsDue(medicine.schedules, today, Math.min(days, 365));
  return need > 0 && !(days <= 365 && medicine.stock >= need);
}

async function medicinesOf(db: Db, calendarId: string): Promise<Medicine[]> {
  const rows = await db
    .select({
      id: medicines.id, name: medicines.name, form: medicines.form, doseMg: medicines.doseMg, boxCapacity: medicines.boxCapacity, stockAlertThreshold: medicines.stockAlertThreshold,
      stock: sql<number>`coalesce((select sum(m.delta) from stock_movements m where m.medicine_id = "medicines"."id"), 0)::float`,
    })
    .from(medicines).where(and(eq(medicines.calendarId, calendarId), isNull(medicines.deletedAt)));
  const schedules = await db.select().from(medicineSchedules).innerJoin(medicines, eq(medicines.id, medicineSchedules.medicineId)).where(eq(medicines.calendarId, calendarId));
  return rows.map((row) => ({ ...row, schedules: schedules.filter((s) => s.medicine_schedules.medicineId === row.id).map((s) => s.medicine_schedules) }));
}

type Account = { userId: string; language: Language; lowStockRepeat: "once" | "daily" | "weekly"; pillboxDay: number | null; hideNames: boolean };

/** What an account is to be told today, calendar by calendar. */
async function dueFor(db: Db, account: Account, today: Day, zone: string): Promise<Reminder[]> {
  const text = textsIn(account.language);
  const number = (value: number) => new Intl.NumberFormat(account.language, { maximumFractionDigits: 2 }).format(value);
  const followed = await db
    .select({ id: calendars.id, name: calendars.name, mode: calendars.stockDecrement, role: calendarMembers.role })
    .from(calendarMembers).innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(and(eq(calendarMembers.userId, account.userId), isNotNull(calendarMembers.acceptedAt), eq(calendarMembers.notificationsEnabled, true), isNull(calendars.deletedAt)));
  const due: Reminder[] = [];
  for (const calendar of followed) {
    const all = await medicinesOf(db, calendar.id);
    const told = await db.select().from(reminders).where(and(eq(reminders.userId, account.userId), eq(reminders.calendarId, calendar.id)));
    const low = all.filter((medicine) => isLow(medicine, today));
    // Bought again: the next time it runs low is told as a new one.
    for (const row of told) if (row.medicineId && !low.some((medicine) => medicine.id === row.medicineId)) await db.delete(reminders).where(eq(reminders.id, row.id));
    const again = { once: Infinity, daily: 1, weekly: 7 }[account.lowStockRepeat];
    const toBuy = low.filter((medicine) => {
      const last = told.filter((row) => row.medicineId === medicine.id).map((row) => dayIn(zone, row.sentAt)).sort().at(-1);
      return !last || daysBetween(last, today) >= again;
    });
    if (toBuy.length > 0) {
      const [first] = toBuy;
      const name = [first.name, first.doseMg === null ? "" : `${number(first.doseMg)} mg`].filter(Boolean).join(" ");
      const several = text("low_stock_several", { count: String(toBuy.length) });
      const push = {
        title: text("low_stock_title", { calendar: calendar.name }),
        body: toBuy.length > 1 ? several : first.stock > 0 ? text("low_stock_one", { medicine: name, tablets: amountIn(account.language, first.stock, first.form) }) : text("low_stock_none", { medicine: name }),
        url: `/calendar/${calendar.id}/stock-alerts`,
      };
      due.push({
        calendarId: calendar.id, medicineIds: toBuy.map((medicine) => medicine.id), week: null,
        // A phone shows it while locked.
        push: account.hideNames ? { ...push, body: several } : push, email: push,
      });
    }

    if (calendar.mode !== "pillbox" || calendar.role === "viewer" || account.pillboxDay !== weekDay(today)) continue;
    const monday = weekStart(today);
    const filled = await db.select({ week: pillboxFills.weekStart }).from(pillboxFills).where(and(eq(pillboxFills.calendarId, calendar.id), isNull(pillboxFills.restoredAt)));
    const waiting = (week: Day) => !filled.some((fill) => fill.week === week) && tabletsDue(all.flatMap((medicine) => medicine.schedules), week, 7) > 0;
    // As the clients offer it: this week's pillbox, or on Sunday the next one.
    const week = waiting(monday) ? monday : weekDay(today) === 7 && waiting(addDays(monday, 7)) ? addDays(monday, 7) : null;
    if (!week || told.some((row) => row.week === week)) continue;
    const date = new Intl.DateTimeFormat(account.language, { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${week}T00:00:00Z`));
    due.push({
      calendarId: calendar.id, medicineIds: [null], week,
      push: { title: text("pillbox_title"), body: text("pillbox_text", { calendar: calendar.name, date }), url: `/calendar/${calendar.id}/pillbox?week=${week}` },
    });
  }
  return due;
}

/**
 * Tells each account what it asked to be reminded of, once a day from its reminder time, where
 * and in the language it lives: medicines to buy again, as often as its setting says, and the
 * pillbox to fill on the day it is prepared. What was told is written down, so a pass that
 * comes late still tells, and one that comes again tells nothing twice.
 */
export async function sendReminders(db: Db, now: Date, options: Options) {
  const accounts = await db
    .select({
      userId: userSettings.userId, email: user.email, emailEnabled: userSettings.emailEnabled, pushEnabled: userSettings.pushEnabled,
      time: userSettings.notificationTime, timeZone: userSettings.timeZone, language: userSettings.language,
      lowStockRepeat: userSettings.lowStockRepeat, pillboxDay: userSettings.pillboxDay, remindedOn: userSettings.remindedOn, hideNames: userSettings.hideNames,
    })
    .from(userSettings).innerJoin(user, eq(user.id, userSettings.userId));
  let sent = 0, failed = 0;
  for (const account of accounts) {
    const zone = account.timeZone ?? options.timeZone;
    const today = dayIn(zone, now);
    if (account.remindedOn === today || timeIn(zone, now) < account.time) continue;
    const language = account.language ? toLanguage(account.language) : options.language;
    let missed = false;
    for (const { push, email = push, calendarId, medicineIds, week } of await dueFor(db, { ...account, language }, today, zone)) {
      // Written down before it leaves: a reminder that could not be would leave again at every pass.
      const told = await db.insert(reminders).values(medicineIds.map((medicineId) => ({ userId: account.userId, calendarId, medicineId, week, sentAt: now }))).returning({ id: reminders.id });
      let reached = 0, errors = 0;
      if (account.pushEnabled) await pushTo(db, options.sendPush, account.userId, push).then((phones) => { reached += phones; }, () => { errors++; });
      if (account.emailEnabled) await options.sendEmail(reminderEmail(account.email, language, email, `${options.webUrl}/${language}${email.url}`)).then(() => { reached++; }, () => { errors++; });
      // Nothing got through although something should have: the next pass tries again.
      if (errors > 0 && reached === 0) {
        await db.delete(reminders).where(inArray(reminders.id, told.map((row) => row.id)));
        missed = true; failed++;
        continue;
      }
      if (reached > 0) sent++;
    }
    if (!missed) await db.update(userSettings).set({ remindedOn: today, updatedAt: userSettings.updatedAt }).where(eq(userSettings.userId, account.userId));
  }
  return { sent, failed };
}
