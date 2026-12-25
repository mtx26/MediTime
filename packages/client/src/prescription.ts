import { type Day, today as currentDay } from "./days";
import { type Form, type IntakeSchedule, maxSchedules, type Medicine, timesOfDay } from "./medicine";

type Timed = IntakeSchedule;
export type ReadMedicine = { name: string; form?: Form; doseMg: number | null; schedules: Timed[] };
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
        // A medicine of the calendar keeps the form its people gave it.
        form: current?.form ?? line.form ?? "tablet",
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

/** A medicine of the prescription, as it will be saved. `unread` is what the person still has to fill in. */
export type PrescriptionLine = {
  key: number; current: Medicine | null; name: string; form?: Form; doseMg: number | null; schedules: IntakeSchedule[];
  unread: { dose: boolean; schedules: boolean };
};
export type LineChanges = { line: PrescriptionLine; changes: ReturnType<typeof scheduleChanges> };

export const isUnread = ({ unread }: PrescriptionLine) => unread.dose || unread.schedules;

/** Sorts the lines by what they do to the calendar. */
export function reviewLines(lines: PrescriptionLine[], today = currentDay()) {
  const compared: LineChanges[] = lines.map((line) => ({ line, changes: scheduleChanges(line.current?.schedules ?? [], line.schedules, today) }));
  const isSame = ({ line, changes }: LineChanges) =>
    !!line.current && line.name === line.current.name && line.doseMg === line.current.doseMg && !changes.added.length && !changes.removed.length;
  return {
    added: compared.filter(({ line }) => !line.current),
    changed: compared.filter((item) => item.line.current && !isSame(item)),
    same: compared.filter(isSame),
  };
}

/** Moments whose intakes change, shown whole before and after: an alternation split in two would not be understood. */
export function momentChanges({ line, changes }: LineChanges) {
  const at = (schedules: IntakeSchedule[], moment: string) => schedules.filter((s) => s.timeOfDay === moment);
  const touched = timesOfDay.filter((moment) => at([...changes.added, ...changes.removed], moment).length > 0);
  return {
    touched: touched.map((moment) => ({ moment, before: at(changes.removed, moment).length > 0 ? at([...changes.kept, ...changes.removed], moment) : [], after: at(line.schedules, moment) })),
    still: line.current ? timesOfDay.filter((moment) => !touched.includes(moment) && at(changes.kept, moment).length > 0) : [],
  };
}

/** The line put back as the calendar has it; null for a medicine it does not have. */
export const unchangedLine = (line: PrescriptionLine, today = currentDay()): PrescriptionLine | null => line.current && {
  ...line, name: line.current.name, doseMg: line.current.doseMg, schedules: scheduleChanges(line.current.schedules, [], today).removed, unread: { dose: false, schedules: false },
};

/** What the API is asked to save. */
export function changesToSave({ added, changed }: { added: LineChanges[]; changed: LineChanges[] }, remove: string[]) {
  const bare = (schedules: IntakeSchedule[]) => schedules.map(({ timeOfDay, intervalDays, tabletCount, startDate, endDate }) => ({ timeOfDay, intervalDays, tabletCount, startDate, endDate }));
  return {
    create: added.map(({ line }) => ({ name: line.name, form: line.form, doseMg: line.doseMg, schedules: bare(line.schedules) })),
    // Finished intakes stay, for the past weeks, as far as the API takes them.
    update: changed.map(({ line, changes }) => ({ id: line.current!.id, name: line.name, doseMg: line.doseMg, schedules: bare([...changes.over, ...line.schedules].slice(-maxSchedules)) })),
    remove,
  };
}
