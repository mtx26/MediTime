/** Calendar dates are handled as `YYYY-MM-DD` strings: no time zone can shift them. */
export type Day = string;
/** In the order of a day. */
export const timesOfDay = ["morning", "noon", "afternoon", "evening", "bedtime"] as const;
/** Forms the weekly pillbox usually holds; the others are taken straight from their box. */
export const pillboxForms: readonly string[] = ["tablet", "capsule", "sachet"];
export type Schedule = {
  timeOfDay: (typeof timesOfDay)[number];
  intervalDays: number;
  tabletCount: number;
  startDate: Day | null;
  endDate: Day | null;
};

const dayNumber = (day: Day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

export const addDays = (day: Day, count: number): Day =>
  new Date((dayNumber(day) + count) * 86_400_000).toISOString().slice(0, 10);

/** Monday of the week containing `day`. */
export const weekStart = (day: Day): Day => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/** Whether a schedule asks for an intake on `day`: every `intervalDays` days from its start. */
export function isDue(schedule: Schedule, day: Day): boolean {
  if (schedule.endDate && day > schedule.endDate) return false;
  if (!schedule.startDate) return true;
  const elapsed = dayNumber(day) - dayNumber(schedule.startDate);
  return elapsed >= 0 && elapsed % schedule.intervalDays === 0;
}

/** Tablets asked by `schedules` over `days` days from `from`, optionally for some times of day only. */
export function tabletsDue(schedules: Schedule[], from: Day, days: number, times?: Schedule["timeOfDay"][]): number {
  let total = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    for (const schedule of schedules) {
      if (times && !times.includes(schedule.timeOfDay)) continue;
      if (isDue(schedule, day)) total += schedule.tabletCount;
    }
  }
  // Tablet counts have two decimals; summing floats must not leave 0.30000000000000004.
  return Math.round(total * 100) / 100;
}
