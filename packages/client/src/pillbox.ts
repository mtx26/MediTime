import { addDays, coveredUntil, type Day, type Schedule } from "./days";
import { type Form, type TimeOfDay, timesOfDay } from "./medicine";

type Intake = { date: Day; timeOfDay: TimeOfDay; medicineId: string; name: string; form: Form; inPillbox: boolean; doseMg: number | null; tabletCount: number };

/**
 * The pillbox is filled one medicine at a time, for one moment of the day: each is a step.
 * Medicines that do not go in it (a syrup, an inhaler) have none.
 */
export const pillboxSteps = (intakes: Intake[]) => timesOfDay.flatMap((moment) => {
  const own = intakes.filter((i) => i.timeOfDay === moment && i.inPillbox);
  return [...new Set(own.map((i) => i.medicineId))].map((medicineId) => {
    const mine = own.filter((i) => i.medicineId === medicineId);
    return { moment, name: mine[0].name, form: mine[0].form, doseMg: mine[0].doseMg, count: (day: Day) => mine.find((i) => i.date === day)?.tabletCount ?? 0 };
  });
});

/**
 * The pillbox waiting to be prepared: this week's; on Sunday the next one, and this week's only
 * once that one needs nothing. None on Sunday until the next week is known, not to offer the wrong one.
 */
export function pillboxToFill<W extends { fill: unknown; medicines: unknown[] }>(current: W | undefined, next: W | undefined, sunday: boolean): W | undefined {
  if (sunday && !next) return undefined;
  return (sunday ? [next, current] : [current]).find((week) => week && !week.fill && week.medicines.length > 0);
}

/** Boxes that stayed empty because the pillbox was filled with too little stock: the last ones of the week, `missing` tablets of them. */
export function leftEmpty<I extends Intake>(intakes: I[], missing: number): I[] {
  const order = (i: Intake) => i.date + timesOfDay.indexOf(i.timeOfDay);
  let rest = missing;
  return [...intakes].sort((a, b) => order(b).localeCompare(order(a))).flatMap((intake) => {
    const tabletCount = Math.min(intake.tabletCount, rest);
    rest = Math.round((rest - tabletCount) * 100) / 100;
    return tabletCount > 0 ? [{ ...intake, tabletCount }] : [];
  });
}

/** Medicines that will be missing, or to buy again, once the week that starts on `monday` is in the pillbox. */
export function shortAfterFilling<N extends { id: string; stock: number; tablets: number }>(
  needs: N[], medicines: { id: string; stock: number; boxCapacity: number; stockAlertThreshold: number; schedules: Schedule[] }[], monday: Day,
) {
  const sunday = addDays(monday, 6);
  return needs.flatMap((need) => {
    const medicine = medicines.find((m) => m.id === need.id);
    if (!medicine) return [];
    const left = Math.round((need.stock - need.tablets) * 100) / 100;
    const entry = { ...need, left, box: medicine.boxCapacity };
    // `day`: first one whose boxes stay empty when some are missing, else the last one the rest covers.
    if (left < 0) return [{ ...entry, day: medicine.stock < 0 ? monday : addDays(coveredUntil(medicine, monday) ?? sunday, 1) }];
    const until = coveredUntil({ ...medicine, stock: left }, addDays(sunday, 1));
    return until && left <= medicine.stockAlertThreshold ? [{ ...entry, day: until }] : [];
  });
}
