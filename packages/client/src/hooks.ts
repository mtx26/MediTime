import { useQueries, useQuery } from "@tanstack/react-query";
import { addDays, coveredUntil, type Day, type Schedule, today, weekDays } from "./days";
import type { Queries } from "./queries";

type Calendar = { id: string; stockDecrement: "daily" | "pillbox" };
type Stocked = { stock: number; boxCapacity: number; stockAlertThreshold: number; schedules: Schedule[] };

/** Null while the pillbox, which decides from when the stock is used, is not known. */
export function coverage(calendar: Calendar, pillbox: { fill: unknown; weekStart: Day } | undefined, day = today()) {
  const byPillbox = calendar.stockDecrement === "pillbox";
  if (byPillbox && !pillbox) return null;
  // A prepared pillbox already took its whole week out of the stock; one still to prepare will.
  const from = !byPillbox ? day : pillbox!.fill ? addDays(pillbox!.weekStart, 7) : pillbox!.weekStart;
  /** Null when the stock is not tracked, or outlasts the treatment. */
  return (medicine: Stocked) => (medicine.boxCapacity > 0 ? coveredUntil(medicine, from) : null);
}

export const runningOut = <M extends Stocked>(medicines: M[], coveredTo: (medicine: Stocked) => Day | null) => medicines
  // Nothing left to take: no reason to buy it again.
  .flatMap((medicine) => { const until = coveredTo(medicine); return until ? [{ ...medicine, until, low: medicine.stock <= medicine.stockAlertThreshold }] : []; })
  .sort((a, b) => a.until.localeCompare(b.until));

/** What several screens work out from the same queries, on the web and on phones. */
export function createHooks(queries: Queries) {
  /** Gives the last day a medicine's stock covers. Null while unknown. */
  function useCoverage(calendar: Calendar | undefined) {
    const byPillbox = calendar?.stockDecrement === "pillbox";
    const pillbox = useQuery({ ...queries.pillbox(calendar?.id ?? "", today()), enabled: byPillbox });
    return calendar ? coverage(calendar, pillbox.data) : null;
  }

  /** Tracked medicines that will run out, the soonest first. `low`: time to buy it again. */
  function useStock(calendar: Calendar | undefined) {
    const medicines = useQuery({ ...queries.medicines(calendar?.id ?? ""), enabled: !!calendar });
    const until = useCoverage(calendar);
    return medicines.data && until ? runningOut(medicines.data, until) : null;
  }

  const useLowStock = (calendar: Calendar | undefined) => (useStock(calendar) ?? []).filter((medicine) => medicine.low);

  /** What to buy again in all these calendars, the soonest first. */
  function useToBuy<C extends Calendar>(calendars: C[]) {
    const medicines = useQueries({ queries: calendars.map(({ id }) => queries.medicines(id)) });
    const pillboxes = useQueries({ queries: calendars.map(({ id, stockDecrement }) => ({ ...queries.pillbox(id, today()), enabled: stockDecrement === "pillbox" })) });
    return calendars.flatMap((calendar, index) => {
      const until = coverage(calendar, pillboxes[index].data);
      return runningOut(medicines[index].data ?? [], until ?? (() => null)).filter(({ low }) => low).map((medicine) => ({ calendar, medicine }));
    }).sort((a, b) => a.medicine.until.localeCompare(b.medicine.until));
  }

  /** The pillbox waiting to be prepared: this week's, or on Sunday the next one. */
  function useWeekToFill(calendar: Calendar & { role: string }) {
    const week = weekDays(today());
    const enabled = calendar.stockDecrement === "pillbox" && calendar.role !== "viewer";
    const next = addDays(week[0], 7);
    const current = useQuery({ ...queries.pillbox(calendar.id, today()), enabled });
    const following = useQuery({ ...queries.pillbox(calendar.id, next), enabled: enabled && today() === week[6] });
    const waiting = (data: typeof current.data) => data && !data.fill && data.medicines.length > 0;
    return waiting(current.data) ? week[0] : waiting(following.data) ? next : null;
  }

  return { useCoverage, useStock, useLowStock, useToBuy, useWeekToFill };
}
