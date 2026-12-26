import { addDays, type Day, isDue, today } from "./days";
import type { Format, Translate } from "./format";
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
export type WidgetEntry = { date: Date; props: IntakesWidget };

/** Intakes may be changed by someone else: past this, the widget asks to open the application rather than show old ones. */
const daysAhead = 7;
/** A moment stays the next one for a while after its hour: people are not on time. */
const graceHours = 2;

const at = (day: Day, time: string) => {
  const [year, month, date] = day.split("-").map(Number), [hours, minutes] = time.split(":").map(Number);
  return new Date(year, month - 1, date, hours, minutes);
};

type Due = Pick<Medicine, "name" | "form" | "schedules">;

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
