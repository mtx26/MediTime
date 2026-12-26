import { addDays, type Day, isDue, today, weekDays } from "./days";
import type { Format, Translate } from "./format";
import { coverage, runningOut } from "./hooks";
import { type Medicine, type TimeOfDay, timesOfDay } from "./medicine";

/**
 * What the widgets of a phone show. A widget runs apart from the application, without its
 * texts nor its cache: it receives everything ready to be written, for the coming days.
 */

/** When each moment of the day is, as `HH:MM`. */
export type MomentTimes = Record<TimeOfDay, string>;
export const defaultMomentTimes: MomentTimes = { morning: "08:00", noon: "12:00", afternoon: "16:00", evening: "19:00", bedtime: "22:00" };

export type WidgetLine = { name: string; quantity: string };
export type WidgetMoment = { id: TimeOfDay; title: string; lines: WidgetLine[] };
export type IntakesWidget = {
  calendar: string;
  /** What to take next: `Ce soir`, `Demain matin`. Null when nothing is planned within two days. */
  next: WidgetMoment | null;
  /** Every moment of the day that has something to take. */
  day: WidgetMoment[];
  title: string;
  /** Written instead of the intakes when there are none, or when the phone has not opened MediTime for too long. */
  empty: string | null;
};
export type StockWidget = {
  calendar: string;
  title: string;
  /** Medicines to buy again. */
  count: number;
  /** The one that runs out first. `share`: of a full box, from 0 to 1. */
  first: { name: string; left: string; share: number } | null;
  empty: string | null;
};
export type PillboxWidget = { calendar: string; title: string; /** `28 déc. – 3 janv.` */ week: string; /** The page that fills it, null when there is nothing to fill. */ fill: string | null };

/** What one calendar shows from this date on. */
export type WidgetEntry<T = IntakesWidget> = { date: Date; props: T };
/** Everything one widget may show: the person chooses the calendar in the widget itself. */
export type WidgetContent<T> = { calendars: (T & { id: string })[]; empty: string };

/** Intakes may be changed by someone else: past this, the widget asks to open the application rather than show old ones. */
const daysAhead = 7;
/** A moment stays the next one for a while after its hour: people are not on time. */
const graceHours = 2;

const at = (day: Day, time: string) => {
  const [year, month, date] = day.split("-").map(Number), [hours, minutes] = time.split(":").map(Number);
  return new Date(year, month - 1, date, hours, minutes);
};

type Due = Pick<Medicine, "name" | "form" | "schedules">;
type Stocked = Pick<Medicine, "name" | "form" | "stock" | "boxCapacity" | "stockAlertThreshold" | "schedules">;
type Week = { weekStart: Day; fill: unknown; medicines: unknown[] };

function momentsOf(medicines: Due[], day: Day, title: (id: TimeOfDay) => string, format: Format): WidgetMoment[] {
  return timesOfDay.flatMap((id) => {
    const lines = medicines.flatMap(({ name, form, schedules }) => {
      // Hundredths, as stored: adding decimals would drift.
      const count = schedules.reduce((sum, s) => (s.timeOfDay === id && isDue(s, day) ? sum + Math.round(s.tabletCount * 100) : sum), 0) / 100;
      return count > 0 ? [{ name, quantity: format.amount(count, form) }] : [];
    });
    return lines.length ? [{ id, title: title(id), lines }] : [];
  });
}

/** What to show and from when: one entry each time the next intake changes. */
export function intakesTimeline(calendar: { name: string }, medicines: Due[], times: MomentTimes, t: Translate, format: Format, now = new Date()): WidgetEntry[] {
  const start = today(now);
  const entries: WidgetEntry[] = [];
  const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
  for (let i = 0; i < daysAhead; i++) {
    const date = addDays(start, i);
    const day = momentsOf(medicines, date, (id) => t(id), format);
    const tomorrow = momentsOf(medicines, addDays(date, 1), (id) => t(`widgets.tomorrow_${id}`), format)[0] ?? null;
    let from = at(date, "00:00");
    const midnight = at(addDays(date, 1), "00:00");
    const add = (next: WidgetMoment | null) => entries.push({ date: from, props: {
      calendar: calendar.name, title: t("widgets.today"), day, next, empty: next ? null : t("widgets.nothing"),
    } });
    for (const moment of day) {
      const over = at(date, times[moment.id]);
      over.setHours(over.getHours() + graceHours);
      const until = over < midnight ? over : midnight;
      // Two moments may be set at the same hour, or the other way round: the later one is then shown at its turn.
      if (until <= from) continue;
      add({ ...moment, title: upperFirst(t(`calendar_list.when_${moment.id}`)) });
      from = until;
    }
    if (from < midnight) add(tomorrow);
  }
  entries.push({ date: at(addDays(start, daysAhead), "00:00"), props: { calendar: calendar.name, title: t("widgets.today"), day: [], next: null, empty: t("widgets.outdated") } });
  // The first one shown is the one of now: what came before it is over.
  const current = entries.findLastIndex((entry) => entry.date <= now);
  return entries.slice(Math.max(0, current));
}

/** Medicines to buy again, day after day: a stock that follows the days goes down without anyone opening the application. */
export function stockTimeline(calendar: { id: string; name: string; stockDecrement: "daily" | "pillbox" }, medicines: Stocked[], pillbox: Week | undefined, t: Translate, format: Format, now = new Date()): WidgetEntry<StockWidget>[] {
  const start = today(now);
  const common = { calendar: calendar.name, title: t("shopping.title") };
  const taken = ({ schedules }: Stocked, day: Day) => schedules.reduce((sum, s) => (isDue(s, day) ? sum + Math.round(s.tabletCount * 100) : sum), 0);
  const entries = Array.from({ length: daysAhead }, (_, i): WidgetEntry<StockWidget> => {
    const day = addDays(start, i);
    const byDay = calendar.stockDecrement === "daily";
    // As the server counts: the tablets of a day leave the stock once that day is over.
    const then = !byDay ? medicines : medicines.map((medicine) => ({
      ...medicine,
      stock: (Math.round(medicine.stock * 100) - Array.from({ length: i }, (_, past) => taken(medicine, addDays(start, past))).reduce((a, b) => a + b, 0)) / 100,
    }));
    const low = runningOut(then, coverage(calendar, pillbox, day) ?? (() => null)).filter((medicine) => medicine.low);
    const [first] = low;
    return { date: at(day, "00:00"), props: {
      ...common, count: low.length, empty: first ? null : t("widgets.enough"),
      first: first ? { name: first.name, left: format.shortage(first.stock, first.form), share: Math.min(1, Math.max(0, first.stock / first.boxCapacity)) } : null,
    } };
  });
  return [...entries, { date: at(addDays(start, daysAhead), "00:00"), props: { ...common, count: 0, first: null, empty: t("widgets.outdated") } }];
}

/** The pillbox waiting to be prepared, by the rule of the application: this week's, or on Sunday the next one. */
export function pillboxTimeline(calendar: { id: string; name: string }, current: Week, next: Week, t: Translate, format: Format, now = new Date()): WidgetEntry<PillboxWidget>[] {
  const start = today(now);
  const waiting = (week: Week) => !week.fill && week.medicines.length > 0;
  const entries = Array.from({ length: daysAhead }, (_, i): WidgetEntry<PillboxWidget> => {
    const day = addDays(start, i), week = weekDays(day);
    const own = week[0] === current.weekStart ? current : next;
    const toFill = waiting(own) ? own : own === current && day === week[6] && waiting(next) ? next : null;
    const shown = (toFill ?? own).weekStart;
    return { date: at(day, "00:00"), props: {
      calendar: calendar.name, week: `${format.shortDay(shown)} – ${format.shortDay(addDays(shown, 6))}`,
      title: t(toFill ? "widgets.to_fill" : own.medicines.length > 0 ? "widgets.filled" : "pillbox.empty"),
      fill: toFill && `/calendar/${calendar.id}/pillbox?week=${shown}`,
    } };
  });
  return [...entries, { date: at(addDays(start, daysAhead), "00:00"), props: { calendar: calendar.name, week: "", title: t("widgets.outdated"), fill: null } }];
}

/** One timeline for the widget from those of its calendars: an entry each time one of them changes. */
export function widgetContent<T extends object>(calendars: { id: string; entries: WidgetEntry<T>[] }[], t: Translate, now = new Date()): WidgetEntry<WidgetContent<T>>[] {
  const empty = t("widgets.signed_out");
  const shown = calendars.filter(({ entries }) => entries.length > 0);
  if (shown.length === 0) return [{ date: now, props: { calendars: [], empty } }];
  const dates = [...new Set(shown.flatMap(({ entries }) => entries.map(({ date }) => date.getTime())))].sort((a, b) => a - b);
  return dates.map((time) => ({ date: new Date(time), props: {
    empty, calendars: shown.map(({ id, entries }) => ({ id, ...(entries.findLast(({ date }) => date.getTime() <= time) ?? entries[0]).props })),
  } }));
}
