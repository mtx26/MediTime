/** Calendar days are `YYYY-MM-DD` strings, as in the API: no time zone can shift them. */
export type Day = string;
export type Schedule = { intervalDays: number; tabletCount: number; startDate: Day | null; endDate: Day | null };

const dayNumber = (day: Day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** The current day where the person is, not in UTC. */
export const today = (now = new Date()): Day =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

export const addDays = (day: Day, count: number): Day =>
  new Date((dayNumber(day) + count) * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: Day, to: Day) => dayNumber(to) - dayNumber(from);

/** The seven days, from Monday, of the week containing `day`. */
export function weekDays(day: Day): Day[] {
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Weeks to show for the month of `day`: whole weeks, so the first and last may overlap other months. */
export function monthWeeks(day: Day): Day[][] {
  const month = day.slice(0, 7);
  const weeks: Day[][] = [];
  for (let week = weekDays(`${month}-01`); weeks.length === 0 || week[0].startsWith(month); week = weekDays(addDays(week[0], 7))) weeks.push(week);
  return weeks;
}

/** First day of the month `count` months away from the one of `day`. */
export function addMonths(day: Day, count: number): Day {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + count, 1)).toISOString().slice(0, 10);
}

/** Same rule as the API: every `intervalDays` days from the start, end included. */
export function isDue(schedule: Schedule, day: Day): boolean {
  if (schedule.endDate && day > schedule.endDate) return false;
  if (!schedule.startDate) return true;
  const elapsed = dayNumber(day) - dayNumber(schedule.startDate);
  return elapsed >= 0 && elapsed % schedule.intervalDays === 0;
}

/**
 * Last day the stock covers, counting intakes from `from`. A stock below zero was already short
 * for the intakes before `from`: the day is then found among them. Null when nothing will run
 * out within two years.
 */
export function coveredUntil(medicine: { stock: number; schedules: Schedule[] }, from: Day): Day | null {
  // Hundredths of a tablet, as stored: adding decimals would drift.
  const taken = (day: Day) => medicine.schedules.reduce((sum, schedule) => (isDue(schedule, day) ? sum + Math.round(schedule.tabletCount * 100) : sum), 0);
  let left = Math.round(medicine.stock * 100);
  if (left < 0) {
    for (let i = 1; i < 730; i++) {
      const day = addDays(from, -i);
      left += taken(day);
      if (left >= 0) return addDays(day, -1);
    }
    return addDays(from, -1); // The schedules changed since: they no longer explain it.
  }
  for (let i = 0; i < 730; i++) {
    const day = addDays(from, i);
    left -= taken(day);
    if (left < 0) return addDays(day, -1);
  }
  return null;
}

/** A day given in the address, if it is one. */
export const dayIn = (text: string | null | undefined): Day | null => (text && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : null);

/** The seven days a treatment is previewed on: the coming ones from today, or the week of today from its Monday. */
export type PreviewWeek = "next" | "week";
export const previewDays = (mode: PreviewWeek, from: Day = today()): Day[] => (mode === "week" ? weekDays(from) : Array.from({ length: 7 }, (_, i) => addDays(from, i)));
