import type { Day, Schedule } from "./days";

type Timed = Schedule & { timeOfDay: "morning" | "noon" | "evening" };
export type ReadMedicine = { name: string; doseMg: number | null; schedules: Timed[] };
type Known = ReadMedicine & { id: string };

const plain = (name: string) => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Whether a line of the prescription asks for what a schedule already does. */
function same(read: Timed, known: Timed, today: Day) {
  if (read.timeOfDay !== known.timeOfDay || read.intervalDays !== known.intervalDays || read.tabletCount !== known.tabletCount || read.endDate !== known.endDate) return false;
  const started = !known.startDate || known.startDate <= today;
  // Every day, a first day in the past changes nothing. Otherwise it decides which days are taken.
  if (read.intervalDays === 1) return started && (!read.startDate || read.startDate <= today) || read.startDate === known.startDate;
  return read.startDate === null || read.startDate === known.startDate;
}

/** What replaces the schedules of a medicine: those that do not change are kept as they are. */
export function scheduleChanges(before: Timed[], after: Timed[], today: Day) {
  const left = before.filter((s) => !s.endDate || s.endDate >= today);
  const kept: Timed[] = [], added: Timed[] = [];
  for (const schedule of after) {
    const at = left.findIndex((known) => same(schedule, known, today));
    if (at < 0) added.push(schedule);
    else kept.push(...left.splice(at, 1));
  }
  return { kept, added, removed: left, /** Finished ones: past weeks still show them. */ over: before.filter((s) => s.endDate && s.endDate < today) };
}

/**
 * Pairs the medicines read on a prescription with those of the calendar, by name then by
 * dose. When two could match, none is chosen: the person sees a new medicine and decides.
 */
export function comparePrescription<K extends Known>(read: ReadMedicine[], known: K[], today: Day) {
  const lines: ReadMedicine[] = [];
  for (const medicine of read) {
    const twin = lines.find((m) => plain(m.name) === plain(medicine.name) && m.doseMg === medicine.doseMg);
    if (twin) twin.schedules = [...twin.schedules, ...medicine.schedules];
    else lines.push({ ...medicine });
  }
  const left = [...known];
  const pairs = new Map<ReadMedicine, K>();
  const pair = (line: ReadMedicine, candidates: K[]) => {
    if (candidates.length !== 1) return;
    pairs.set(line, candidates[0]);
    left.splice(left.indexOf(candidates[0]), 1);
  };
  const named = (line: ReadMedicine) => left.filter((m) => plain(m.name) === plain(line.name));
  for (const line of lines) pair(line, named(line).filter((m) => m.doseMg === line.doseMg));
  for (const line of lines) if (!pairs.has(line) && lines.filter((l) => !pairs.has(l) && plain(l.name) === plain(line.name)).length === 1) pair(line, named(line));

  return {
    lines: lines.map((line) => {
      const current = pairs.get(line) ?? null;
      return {
        current,
        name: current?.name ?? line.name,
        // What could not be read stays as it was.
        doseMg: line.doseMg ?? current?.doseMg ?? null,
        schedules: !current ? line.schedules.map((s) => begun(s, today)) : line.schedules.length === 0 ? scheduleChanges(current.schedules, [], today).removed : settle(current.schedules, line.schedules, today),
        unread: { dose: line.doseMg === null && !current?.doseMg, schedules: line.schedules.length === 0 && !current?.schedules.length },
      };
    }),
    absent: left,
  };
}

/** An intake that skips days is counted from a first day: without one, today, or the last day of what is over. */
const begun = (s: Timed, today: Day): Timed =>
  s.intervalDays > 1 && !s.startDate ? { ...s, startDate: s.endDate && s.endDate < today ? s.endDate : today } : s;

/** Unchanged schedules exactly as stored, then the new ones. */
function settle(before: Timed[], after: Timed[], today: Day) {
  const { kept, added } = scheduleChanges(before, after, today);
  return [...kept, ...added.map((s) => begun(s, today))];
}
